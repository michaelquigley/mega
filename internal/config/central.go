package config

import (
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"github.com/michaelquigley/df/dd"
)

const (
	centralConfigFile = "central.yaml"
	centralDataDir    = "central"
	centralRecordFile = "record.yaml"
	// beside the environment service's 6342, so one machine can run both, and
	// unassigned by IANA as that is.
	defaultCentralListen = "127.0.0.1:6345"

	// EnrollPort is the UDP port environments connect to central at unless
	// 'mega enroll' is given another. browsers never use it: the same number
	// over TCP is only where central listens for the HTTPS proxy.
	EnrollPort = "6345"
)

// Central is the central application's configuration, a file of its own.
type Central struct {
	// Origin is where browsers reach central through the HTTPS proxy in
	// front of it, such as https://mega.hq.example.
	Origin string
	// Listen is where central serves that proxy, loopback only.
	Listen string
	Data   string
	// Quic is where environments connect.
	Quic Quic

	// File is the config file read, or the default looked for.
	File string `dd:"-"`
}

// Quic is the UDP address environments connect to, and the certificate chain
// and private key central presents there.
type Quic struct {
	Listen      string
	Certificate string
	Key         string
}

// LoadCentral resolves central's config from defaults, then the config file,
// then the data and listen flags, as Load does. it does not check that the
// settings a running central needs are there (Validate): setting up the
// account needs only the data directory.
func LoadCentral(configPath, dataOverride, listenOverride string) (*Central, error) {
	cfg := &Central{Listen: defaultCentralListen, File: configPath}
	if cfg.File == "" {
		path, err := defaultConfigPath(centralConfigFile)
		if err != nil {
			return nil, err
		}
		cfg.File = path
	}
	if err := dd.MergeYAMLFile(cfg, cfg.File); err != nil && (configPath != "" || !errors.Is(err, os.ErrNotExist)) {
		return nil, err
	}
	if abs, err := filepath.Abs(cfg.File); err == nil {
		cfg.File = abs
	}
	if dataOverride != "" {
		cfg.Data = dataOverride
	}
	if listenOverride != "" {
		cfg.Listen = listenOverride
	}
	if cfg.Data == "" {
		base, err := defaultDataDir()
		if err != nil {
			return nil, err
		}
		cfg.Data = filepath.Join(base, centralDataDir)
	}
	for _, path := range []*string{&cfg.Data, &cfg.Quic.Certificate, &cfg.Quic.Key} {
		expanded, err := expandPath(*path)
		if err != nil {
			return nil, err
		}
		*path = expanded
	}
	return cfg, nil
}

// Validate checks what a running central needs, and puts the origin in the
// form a browser sends it.
func (c *Central) Validate() error {
	origin, err := browserOrigin(c.Origin)
	if err != nil {
		return c.invalid(err)
	}
	c.Origin = origin
	if err := checkLoopback(c.Listen); err != nil {
		return c.invalid(err)
	}
	if _, _, err := net.SplitHostPort(c.Quic.Listen); err != nil {
		return c.invalid(fmt.Errorf("quic.listen: name the address and UDP port environments connect to, such as 0.0.0.0:6345, not '%s'", c.Quic.Listen))
	}
	if c.Quic.Certificate == "" || c.Quic.Key == "" {
		return c.invalid(errors.New("quic.certificate and quic.key: name the files holding the certificate chain and its private key"))
	}
	return nil
}

func (c *Central) invalid(err error) error {
	return fmt.Errorf("invalid config '%s': %w", c.File, err)
}

// browserOrigin is origin as a browser writes it in a request: lower case,
// with no path and no default port.
func browserOrigin(origin string) (string, error) {
	u, err := url.Parse(origin)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || strings.Trim(u.Path, "/") != "" || u.RawQuery != "" || u.Fragment != "" {
		return "", fmt.Errorf("origin: name the https address browsers reach central at, such as https://mega.hq.example, not '%s'", origin)
	}
	return "https://" + strings.TrimSuffix(strings.ToLower(u.Host), ":443"), nil
}

// EnrollAt is what an operator gives 'mega enroll' to reach this central:
// the origin's host, and the UDP port where it is not the default.
func (c *Central) EnrollAt() string {
	origin, _ := url.Parse(c.Origin)
	host := origin.Hostname()
	if _, port, _ := net.SplitHostPort(c.Quic.Listen); port != EnrollPort {
		return net.JoinHostPort(host, port)
	}
	return host
}

// RecordPath is central's one document: its account, browser sessions and
// enrolled environments.
func (c *Central) RecordPath() string {
	return filepath.Join(c.Data, centralRecordFile)
}

// LockPath is the file whose exclusive hold makes one process the data
// directory's only writer.
func (c *Central) LockPath() string {
	return filepath.Join(c.Data, lockFile)
}

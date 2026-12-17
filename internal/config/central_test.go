package config

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func centralFile(t *testing.T, body string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "central.yaml")
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

const quicLines = "quic:\n  listen: 127.0.0.1:16345\n  certificate: ~/chain.pem\n  key: /etc/key.pem\n"

func TestCentralsDefaults(t *testing.T) {
	config, data, home := t.TempDir(), t.TempDir(), t.TempDir()
	t.Setenv("XDG_CONFIG_HOME", config)
	t.Setenv("XDG_DATA_HOME", data)
	t.Setenv("HOME", home)
	cfg, err := LoadCentral("", "", "")
	if err != nil {
		t.Fatal(err)
	}
	if cfg.File != filepath.Join(config, "mega", "central.yaml") || cfg.Data != filepath.Join(data, "mega", "central") || cfg.Listen != "127.0.0.1:6345" {
		t.Errorf("defaults: %+v", cfg)
	}
	if err := cfg.Validate(); err == nil || !strings.Contains(err.Error(), "origin") || !strings.Contains(err.Error(), cfg.File) {
		t.Errorf("with no config: %v", err)
	}
	if _, err := LoadCentral(filepath.Join(config, "absent.yaml"), "", ""); err == nil {
		t.Error("an explicit config that does not exist was accepted")
	}

	cfg, err = LoadCentral(centralFile(t, "origin: https://Mega.HQ.example:443/\ndata: ~/c\n"+quicLines), "", "")
	if err != nil {
		t.Fatal(err)
	}
	if err := cfg.Validate(); err != nil {
		t.Fatal(err)
	}
	if cfg.Origin != "https://mega.hq.example" || cfg.Data != filepath.Join(home, "c") || cfg.Quic.Certificate != filepath.Join(home, "chain.pem") {
		t.Errorf("from the file: %+v", cfg)
	}
	// what the page tells a machine to enroll at.
	for listen, want := range map[string]string{"127.0.0.1:16345": "mega.hq.example:16345", "0.0.0.0:6345": "mega.hq.example", ":6345": "mega.hq.example"} {
		cfg.Quic.Listen = listen
		if got := cfg.EnrollAt(); got != want {
			t.Errorf("with quic.listen %s a machine enrolls at %s, want %s", listen, got, want)
		}
	}
	if cfg, err = LoadCentral(cfg.File, "/elsewhere", "127.0.0.1:9"); err != nil || cfg.Data != "/elsewhere" || cfg.Listen != "127.0.0.1:9" {
		t.Errorf("the flags: %+v, %v", cfg, err)
	}
}

func TestCentralRefusesAnUnusableConfig(t *testing.T) {
	for name, body := range map[string]string{
		"http":                "origin: http://mega.example\n" + quicLines,
		"a path":              "origin: https://mega.example/mega\n" + quicLines,
		"no scheme":           "origin: mega.example\n" + quicLines,
		"a reachable listen":  "origin: https://mega.example\nlisten: 0.0.0.0:6345\n" + quicLines,
		"no quic":             "origin: https://mega.example\n",
		"no quic certificate": "origin: https://mega.example\nquic:\n  listen: 127.0.0.1:16345\n  key: /k\n",
	} {
		cfg, err := LoadCentral(centralFile(t, body), "", "")
		if err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if err := cfg.Validate(); err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}

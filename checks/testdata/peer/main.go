// peer stands in for a machine whose mega speaks the next protocol: it reads
// the machine's enrollment, dials central as that machine would, and says the
// version after this build's in its opening exchange, as the stage 3 test peer
// does. it is for the rehearsal (checks/rehearsal.mjs), which builds it, and
// is never part of an installed mega: go leaves testdata out of ./... .
//
//	peer <data>/enrollment.yaml
//
// it prints the serial of the certificate central showed, then what central
// answered, and exits 0 only when central turned it away for its protocol.
// central's certificate is checked as the machine checks it, against the
// system's roots, which SSL_CERT_FILE can name.
package main

import (
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"os"
	"time"

	"github.com/michaelquigley/mega/internal/enrollment"
	"github.com/michaelquigley/mega/internal/link"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	if len(os.Args) != 2 {
		return errors.New("usage: peer <enrollment.yaml>")
	}
	held, err := enrollment.Load(os.Args[1])
	if err != nil || held == nil {
		return fmt.Errorf("no enrollment at %s: %v", os.Args[1], err)
	}
	host, _, _ := net.SplitHostPort(held.Central)
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	conn, err := link.Connect(ctx, held.Central, &tls.Config{ServerName: host})
	if err != nil {
		return err
	}
	defer conn.CloseWithError(0, "")
	fmt.Printf("serial %s\n", conn.ConnectionState().TLS.PeerCertificates[0].SerialNumber.Text(16))
	_, err = link.Greet(ctx, conn, &link.Hello{Version: link.Version + 1, Environment: held.Environment, Credential: held.Credential})
	var mismatch *link.MismatchError
	if !errors.As(err, &mismatch) {
		return fmt.Errorf("central did not turn the peer away for its protocol: %v", err)
	}
	fmt.Printf("turned away: %v\n", mismatch)
	return nil
}

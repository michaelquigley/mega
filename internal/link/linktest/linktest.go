// Package linktest makes link connections over loopback UDP for tests, with a
// certificate authority that lives as long as the test.
package linktest

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"math/big"
	"testing"
	"time"

	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/link"
)

// ServerName is the name central's test certificate is valid for.
const ServerName = "central.test"

// Wait bounds every wait a link test makes.
const Wait = 10 * time.Second

// Central is a listener for environments, with what one needs to trust it.
type Central struct {
	*quic.Listener
	// Trust is an environment's TLS configuration: the right name and root.
	Trust *tls.Config
}

// Listen starts a central on a loopback port of its own.
func Listen(t testing.TB) *Central {
	t.Helper()
	root := &x509.Certificate{
		SerialNumber:          big.NewInt(1),
		Subject:               pkix.Name{CommonName: "link test authority"},
		NotBefore:             time.Now().Add(-time.Hour),
		NotAfter:              time.Now().Add(time.Hour),
		IsCA:                  true,
		BasicConstraintsValid: true,
		KeyUsage:              x509.KeyUsageCertSign,
	}
	leaf := &x509.Certificate{
		SerialNumber: big.NewInt(2),
		DNSNames:     []string{ServerName},
		NotBefore:    root.NotBefore,
		NotAfter:     root.NotAfter,
		KeyUsage:     x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
	}
	rootKey, leafKey := key(t), key(t)
	root = sign(t, root, root, rootKey, rootKey)
	leaf = sign(t, leaf, root, leafKey, rootKey)

	listener, err := link.Listen("127.0.0.1:0", &tls.Config{
		Certificates: []tls.Certificate{{Certificate: [][]byte{leaf.Raw}, PrivateKey: leafKey}},
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { listener.Close() })
	roots := x509.NewCertPool()
	roots.AddCert(root)
	return &Central{Listener: listener, Trust: &tls.Config{ServerName: ServerName, RootCAs: roots}}
}

// Connect has an environment connect, and returns its end and central's.
func (c *Central) Connect(t testing.TB) (environment, central *quic.Conn) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), Wait)
	defer cancel()
	environment, err := link.Connect(ctx, c.Addr().String(), c.Trust)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { environment.CloseWithError(0, "") })
	central, err = c.Accept(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { central.CloseWithError(0, "") })
	return environment, central
}

func key(t testing.TB) *ecdsa.PrivateKey {
	t.Helper()
	k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	return k
}

func sign(t testing.TB, cert, by *x509.Certificate, certKey, byKey *ecdsa.PrivateKey) *x509.Certificate {
	t.Helper()
	der, err := x509.CreateCertificate(rand.Reader, cert, by, &certKey.PublicKey, byKey)
	if err != nil {
		t.Fatal(err)
	}
	signed, err := x509.ParseCertificate(der)
	if err != nil {
		t.Fatal(err)
	}
	return signed
}

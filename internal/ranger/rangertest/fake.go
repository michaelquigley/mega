// Package rangertest is a fake Ranger for tests: the test binary itself, run
// as 'ranger serve --config FILE --port 0 --announce-json' with Env naming
// how it behaves. a test links it into a directory as 'ranger' (Install),
// and the fake announces the name of that directory as its build, so a
// restart that finds another executable shows another build.
package rangertest

import (
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"testing"
	"time"
)

// Env names the fake's behaviour:
//   - serve announces and serves until SIGTERM; GET /config answers the
//     config file as it is now.
//   - fail says why on stderr and exits 1 without announcing.
//   - silent never announces.
//   - garbage announces a line that is not JSON.
//   - stubborn serves, as serve does, and ignores SIGTERM.
const Env = "MEGA_FAKE_RANGER"

// Run acts as the fake and exits when the test binary runs as 'ranger',
// as Install links it, or with Env set; it returns otherwise. a TestMain
// calls it first. with no Env, the fake serves: a mega under test finds it
// in an environment its shell resolved, which keeps no Env.
func Run() {
	mode, set := os.LookupEnv(Env)
	if !set && filepath.Base(os.Args[0]) != "ranger" {
		return
	}
	if mode == "" {
		mode = "serve"
	}
	os.Exit(fake(mode))
}

// Install links the test binary into dir as 'ranger', so it announces dir's
// name as its build. it returns the link.
func Install(t testing.TB, dir string) string {
	t.Helper()
	self, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	link := filepath.Join(dir, "ranger")
	if err := os.Symlink(self, link); err != nil {
		t.Fatal(err)
	}
	return link
}

func fake(mode string) int {
	args := os.Args[1:]
	if len(args) != 6 || args[0] != "serve" || args[1] != "--config" || args[3] != "--port" || args[4] != "0" || args[5] != "--announce-json" {
		fmt.Fprintf(os.Stderr, "error: unexpected arguments %q\n", args)
		return 2
	}
	file := args[2]
	if _, err := os.ReadFile(file); err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		return 1
	}
	build := "fake " + filepath.Base(filepath.Dir(os.Args[0]))
	switch mode {
	case "fail":
		fmt.Fprintln(os.Stderr, "error: the fake was told to fail")
		return 1
	case "silent":
		time.Sleep(time.Hour)
		return 0
	case "garbage":
		fmt.Println("listening, probably")
		time.Sleep(time.Hour)
		return 0
	case "stubborn":
		signal.Ignore(syscall.SIGTERM)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		fmt.Fprintf(os.Stderr, "error: %v\n", err)
		return 1
	}
	http.HandleFunc("GET /config", func(w http.ResponseWriter, _ *http.Request) {
		data, err := os.ReadFile(file)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Write(data)
	})
	go http.Serve(listener, nil)
	fmt.Fprintf(os.Stderr, "{\"level\":\"info\",\"msg\":\"serving from %s\"}\n", file)
	fmt.Printf("{\"build\":%q,\"url\":\"http://%s\"}\n", build, listener.Addr())
	if mode == "stubborn" {
		time.Sleep(time.Hour)
		return 0
	}
	signals := make(chan os.Signal, 1)
	signal.Notify(signals, syscall.SIGTERM, syscall.SIGINT)
	<-signals
	return 0
}

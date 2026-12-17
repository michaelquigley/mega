package main

import (
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/michaelquigley/df/dl"
	"golang.org/x/sys/unix"
)

// the logs under the state directory, used when mega serves with no terminal
// to write to, as when the desktop launcher starts the daemon. central's is
// its own, since one machine may run both.
const (
	logFileName        = "mega.log"
	centralLogFileName = "central.log"
)

// logPath is where mega logs with no terminal: name under $XDG_STATE_HOME/mega
// for an absolute XDG_STATE_HOME, else under ~/.local/state/mega.
func logPath(name string) (string, error) {
	return logPathFromEnv(name, os.Getenv("XDG_STATE_HOME"), os.Getenv("HOME"))
}

func logPathFromEnv(name, xdgStateHome, home string) (string, error) {
	if filepath.IsAbs(xdgStateHome) {
		return filepath.Join(xdgStateHome, "mega", name), nil
	}
	if home == "" {
		return "", errors.New("HOME is required when XDG_STATE_HOME is unset or relative")
	}
	return filepath.Join(home, ".local", "state", "mega", name), nil
}

// logsToFile is whether this process logs to the log file, as a command that
// serves with no terminal does; the version panel says so.
var logsToFile bool

// onTerminal is whether f is a terminal. a character device is not enough:
// /dev/null is one, and a launcher often hands a daemon exactly that.
func onTerminal(f *os.File) bool {
	_, err := unix.IoctlGetTermios(int(f.Fd()), getTermios)
	return err == nil
}

// initLogging sets dl up for the command about to run: the level the flags
// ask for, and, for a command that serves (serve, daemon, the bare default,
// or central) with no terminal on stdout, output appended to its log file
// rather than lost. logFile is empty for a command that does not serve. dl
// writes JSON lines when not on a terminal.
func initLogging(logFile string) {
	options := dl.DefaultOptions().SetTrimPrefix(trimPrefix)
	if verbose {
		options.SetLevel(slog.LevelDebug)
	}
	if logFile != "" && !onTerminal(os.Stdout) {
		if f, path, err := openLog(logFile); err != nil {
			fmt.Fprintf(os.Stderr, "mega: logging to stdout, since the log file cannot be opened: %v\n", err)
		} else {
			// dl decides json and colour from stdout, which can look like a
			// terminal when it is /dev/null; the file always takes json lines.
			options.SetOutput(f)
			options.UseJSON = true
			options.UseColor = false
			logsToFile = true
			defer dl.Infof("logging to '%s'", path)
		}
	}
	dl.Init(options)
}

// logLimit is the size past which the log is moved aside at start-up.
const logLimit = 10 << 20

// capLog moves a log larger than limit to <path>.1, replacing an earlier one,
// so the next open starts a fresh file. it runs only at start-up: a running
// mega's log grows until the next start.
func capLog(path string, limit int64) error {
	info, err := os.Stat(path)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return err
	}
	if info.Size() <= limit {
		return nil
	}
	return os.Rename(path, path+".1")
}

// openLog opens the log file for appending, making its directory private.
func openLog(name string) (*os.File, string, error) {
	path, err := logPath(name)
	if err != nil {
		return nil, "", err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, "", err
	}
	if err := capLog(path, logLimit); err != nil {
		fmt.Fprintf(os.Stderr, "mega: the log could not be moved aside: %v\n", err)
	}
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_APPEND, 0o600)
	if err != nil {
		return nil, "", err
	}
	return f, path, nil
}

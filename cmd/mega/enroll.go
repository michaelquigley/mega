package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/spf13/cobra"

	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/enrollment"
	"github.com/michaelquigley/mega/internal/registry"
	"github.com/michaelquigley/mega/internal/server"
)

// reloadTimeout bounds asking the running mega to take the enrollment up.
const reloadTimeout = 10 * time.Second

var enrollReplace bool

var enrollCmd = &cobra.Command{
	Use:   "enroll HOST[:PORT]",
	Short: "Join this machine's mega to a central application",
	Long: `Join this machine's mega to a central application.

In central, choose Add environment on the Environments page and name this
machine. Run this command on the machine and paste the token at the prompt.
PORT is the UDP port central takes environments at, ` + config.EnrollPort + ` unless given.

A mega belongs to one central at a time.`,
	Args: cobra.ExactArgs(1),
	RunE: runEnroll,
}

func init() {
	enrollCmd.Flags().BoolVar(&enrollReplace, "replace", false, "Replace the enrollment this machine already has")
	rootCmd.AddCommand(enrollCmd)
}

func runEnroll(_ *cobra.Command, args []string) error {
	address, err := centralAddress(args[0])
	if err != nil {
		return err
	}
	cfg, err := config.Load(configPath, dataPath, listenAddr)
	if err != nil {
		return fmt.Errorf("loading config: %w", err)
	}
	lock, err := registry.AcquireLock(cfg.EnrollLockPath())
	if errors.Is(err, registry.ErrLocked) {
		return fmt.Errorf("another 'mega enroll' is under way for the data directory '%s'", cfg.Data)
	}
	if err != nil {
		return err
	}
	defer lock.Release()

	if !enrollReplace {
		held, err := enrollment.Load(cfg.EnrollmentPath())
		if err != nil {
			return fmt.Errorf("%w; to enroll in its place, add --replace", err)
		}
		if held != nil {
			return fmt.Errorf("this machine is already enrolled, at '%s'; to enroll in its place, add --replace, and revoke the old environment there", held.Central)
		}
	}
	token, err := askUnseen(bufio.NewReader(os.Stdin), "token: ")
	if err != nil {
		return err
	}
	if token = strings.TrimSpace(token); token == "" {
		return errors.New("no token was given; nothing was changed")
	}

	enrolled, name, err := enrollment.Enroll(context.Background(), address, token, centralRoots)
	if errors.Is(err, enrollment.ErrUncertain) {
		return fmt.Errorf("%w; look at central's Environments page, revoke this machine if it is listed, and add it again for a new token", err)
	}
	if err != nil {
		return fmt.Errorf("enrolling at '%s': %w; nothing was changed", address, err)
	}
	if err := enrolled.Save(cfg.EnrollmentPath()); err != nil {
		return fmt.Errorf("central enrolled this machine as '%s', but the credential could not be saved: %w; revoke '%s' on central's Environments page and add it again for a new token", name, err, name)
	}
	fmt.Printf("enrolled as '%s' at '%s'\n", name, address)
	if err := reloadRunning(cfg, enrolled.Environment); err != nil {
		fmt.Printf("the credential is saved, and mega will connect when it next starts (no running mega took it up: %v)\n", err)
		return nil
	}
	fmt.Println("the running mega has the credential and is connecting; central's Environments page shows when it has")
	return nil
}

// centralAddress is the host and port in what the operator typed.
func centralAddress(given string) (string, error) {
	host, port, err := net.SplitHostPort(given)
	if err != nil {
		host, port = given, config.EnrollPort
	}
	if n, err := strconv.ParseUint(port, 10, 16); err != nil || n == 0 || host == "" || strings.ContainsAny(host, "/:@ ") {
		return "", fmt.Errorf("'%s' is not a host, or a host and port, such as mega.hq.example", given)
	}
	return net.JoinHostPort(host, port), nil
}

// reloadRunning has the mega serving this data directory take up the saved
// enrollment. the address its lock records may be left from one that has
// stopped, with another mega there since, so the answer must name the
// environment just enrolled.
func reloadRunning(cfg *config.Config, environment string) error {
	holder := registry.Holder(cfg.LockPath())
	if holder == "" {
		return errors.New("none has run here")
	}
	client := &http.Client{Timeout: reloadTimeout}
	resp, err := client.Post(holder+"/api/enrollment/reload", "application/json", nil)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("'%s' answered with status %d", holder, resp.StatusCode)
	}
	reloaded := &server.Reloaded{}
	if err := dd.BindJSONReader(reloaded, resp.Body); err != nil || reloaded.Environment != environment {
		return fmt.Errorf("what answers at '%s' serves another data directory", holder)
	}
	return nil
}

package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strings"
	"syscall"

	"golang.org/x/sys/unix"
)

// ask prompts for one line of standard input, which in reads.
func ask(in *bufio.Reader, label string) (string, error) {
	fmt.Print(label)
	line, err := in.ReadString('\n')
	if err != nil && !(errors.Is(err, io.EOF) && line != "") {
		return "", fmt.Errorf("reading the answer: %w", err)
	}
	return strings.TrimRight(line, "\r\n"), nil
}

// askUnseen is ask with a terminal's echo off until it returns. an interrupt
// meanwhile puts the echo back before it ends mega.
func askUnseen(in *bufio.Reader, label string) (string, error) {
	fd := int(os.Stdin.Fd())
	seen, err := unix.IoctlGetTermios(fd, getTermios)
	if err != nil {
		// not a terminal, so nothing echoes.
		return ask(in, label)
	}
	interrupted := make(chan os.Signal, 1)
	signal.Notify(interrupted, syscall.SIGINT, syscall.SIGTERM)
	defer signal.Stop(interrupted)
	unseen := *seen
	unseen.Lflag &^= unix.ECHO
	if err := unix.IoctlSetTermios(fd, setTermios, &unseen); err != nil {
		return "", fmt.Errorf("turning the terminal's echo off: %w", err)
	}
	restore := func() {
		_ = unix.IoctlSetTermios(fd, setTermios, seen)
		fmt.Println()
	}
	answered := make(chan struct{})
	defer close(answered)
	go func() {
		select {
		case <-interrupted:
			restore()
			os.Exit(130)
		case <-answered:
		}
	}()
	defer restore()
	return ask(in, label)
}

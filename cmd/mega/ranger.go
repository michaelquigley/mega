package main

import (
	"context"
	"os"
	"path/filepath"

	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/environ"
	"github.com/michaelquigley/mega/internal/ranger"
	"github.com/michaelquigley/mega/internal/service"
)

// newRanger is the Ranger an enabled mega runs, or nil. it finds and runs
// the executable in the operator's environment, as the start-up check of
// the harnesses looks for them, never in a project's activation.
func newRanger(cfg *config.Config, resolver *environ.Resolver) *ranger.Manager {
	if !cfg.Ranger.Enabled {
		return nil
	}
	// Ranger is run in the config's directory, so a relative data directory
	// is made absolute for it.
	file, err := filepath.Abs(cfg.RangerConfigPath())
	if err != nil {
		file = cfg.RangerConfigPath()
	}
	return ranger.New(ranger.Options{
		Binary: cfg.Ranger.Binary,
		File:   file,
		Where:  cfg.Where(),
		Find: func(ctx context.Context) ([]string, error) {
			home, err := os.UserHomeDir()
			if err != nil {
				return nil, err
			}
			resolution, err := resolver.Resolve(ctx, home, "")
			if err != nil {
				return nil, err
			}
			return resolution.Before, nil
		},
	})
}

// followProjects gives Ranger the registered projects now and after every
// change the service announces, until done closes, as the tray follows the
// state. a subscription the service drops for falling behind is taken
// again.
func followProjects(svc interface {
	State() (service.State, error)
	Subscribe() *service.Subscription
}, m *ranger.Manager, done <-chan struct{}) {
	sync := func() {
		st, err := svc.State()
		if err != nil {
			return
		}
		projects := make([]ranger.Project, 0, len(st.Projects))
		for _, p := range st.Projects {
			projects = append(projects, ranger.Project{ID: p.ID, Checkout: p.Checkout})
		}
		m.Sync(projects)
	}
	for {
		sub := svc.Subscribe()
		sync()
		for update := range sub.Updates() {
			if update.StateChanged {
				sync()
			}
		}
		sub.Close()
		select {
		case <-done:
			return
		default:
		}
	}
}

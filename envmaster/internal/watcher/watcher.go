package watcher

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/arseiny/envmaster/internal/config"
	"github.com/fsnotify/fsnotify"
)

// Event represents a file system event
type Event struct {
	Path    string
	Op      fsnotify.Op
	Time    time.Time
	EnvPath string // The envrc path this event relates to
}

// Handler is called when an event occurs
type Handler func(Event)

// Watcher watches for changes to envrc files
type Watcher struct {
	watcher    *fsnotify.Watcher
	config     *config.Config
	handlers   map[string][]Handler
	mu         sync.RWMutex
	watching   bool
	stopCh     chan struct{}
	wg         sync.WaitGroup
	ignoredDirs map[string]bool
}

// Option configures the Watcher
type Option func(*Watcher)

// WithConfig sets the configuration
func WithConfig(cfg *config.Config) Option {
	return func(w *Watcher) {
		w.config = cfg
	}
}

// New creates a new Watcher
func New(opts ...Option) *Watcher {
	w := &Watcher{
		handlers:    make(map[string][]Handler),
		stopCh:     make(chan struct{}),
		ignoredDirs: make(map[string]bool),
	}

	// Set default ignored directories
	defaultIgnored := []string{".git", "node_modules", "vendor", "__pycache__", ".venv"}
	for _, dir := range defaultIgnored {
		w.ignoredDirs[dir] = true
	}

	for _, opt := range opts {
		opt(w)
	}

	return w
}

// Watch starts watching a directory for envrc file changes
func (w *Watcher) Watch(dir string) error {
	w.mu.Lock()
	defer w.mu.Unlock()

	if w.watching {
		return fmt.Errorf("already watching")
	}

	watcher, err := fsnotify.NewWatcher()
	if err != nil {
		return fmt.Errorf("failed to create watcher: %w", err)
	}

	w.watcher = watcher
	w.watching = true

	// Start event loop
	w.wg.Add(1)
	go w.eventLoop()

	// Add initial watch
	if err := watcher.Add(dir); err != nil {
		return fmt.Errorf("failed to add watch: %w", err)
	}

	return nil
}

// Stop stops watching
func (w *Watcher) Stop() error {
	w.mu.Lock()
	defer w.mu.Unlock()

	if !w.watching {
		return nil
	}

	close(w.stopCh)
	w.wg.Wait()

	if err := w.watcher.Close(); err != nil {
		return fmt.Errorf("failed to close watcher: %w", err)
	}

	w.watching = false
	return nil
}

// AddHandler adds an event handler for a specific path
func (w *Watcher) AddHandler(path string, handler Handler) {
	w.mu.Lock()
	defer w.mu.Unlock()

	w.handlers[path] = append(w.handlers[path], handler)
}

// eventLoop processes file system events
func (w *Watcher) eventLoop() {
	defer w.wg.Done()

	for {
		select {
		case <-w.stopCh:
			return
		case event, ok := <-w.watcher.Events:
			if !ok {
				return
			}

			// Skip non-relevant events
			if !w.isRelevantEvent(event) {
				continue
			}

			// Create our event type
			envEvent := Event{
				Path: event.Name,
				Op:   event.Op,
				Time: time.Now(),
			}

			// Find the related envrc file
			envEvent.EnvPath = w.findEnvPath(event.Name)

			// Call handlers
			w.mu.RLock()
			handlers := w.handlers[event.Name]
			for _, h := range handlers {
				go h(envEvent)
			}
			w.mu.RUnlock()

			// Also call global handlers
			w.mu.RLock()
			globalHandlers := w.handlers[""]
			for _, h := range globalHandlers {
				go h(envEvent)
			}
			w.mu.RUnlock()

		case err, ok := <-w.watcher.Errors:
			if !ok {
				return
			}
			log.Printf("watcher error: %v", err)
		}
	}
}

// isRelevantEvent checks if an event is relevant for envrc watching
func (w *Watcher) isRelevantEvent(event fsnotify.Event) bool {
	name := filepath.Base(event.Name)

	// Only care about .envrc and .env files
	if name != ".envrc" && name != ".env" && name != ".allow" && name != ".deny" {
		return false
	}

	// Skip ignored directories
	dir := filepath.Dir(event.Name)
	for w.ignoredDirs[filepath.Base(dir)] {
		return false
	}

	return true
}

// findEnvPath finds the related envrc file for an event
func (w *Watcher) findEnvPath(name string) string {
	base := filepath.Base(name)

	switch base {
	case ".envrc", ".env":
		return name
	case ".allow", ".deny":
		// The envrc file is the same path without the suffix
		return name[:len(name)-len(base)-1]
	default:
		return ""
	}
}

// AddWatch adds a directory to watch
func (w *Watcher) AddWatch(path string) error {
	if w.watcher == nil {
		return fmt.Errorf("watcher not started")
	}
	return w.watcher.Add(path)
}

// RemoveWatch removes a directory from watch
func (w *Watcher) RemoveWatch(path string) error {
	if w.watcher == nil {
		return fmt.Errorf("watcher not started")
	}
	return w.watcher.Remove(path)
}

// WatchDir watches a directory and all its subdirectories for envrc files
func (w *Watcher) WatchDir(dir string) error {
	if err := filepath.Walk(dir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return nil
		}

		if info.IsDir() {
			// Skip ignored directories
			if w.ignoredDirs[info.Name()] {
				return filepath.SkipDir
			}

			// Add directory to watch
			if err := w.AddWatch(path); err != nil {
				log.Printf("failed to watch %s: %v", path, err)
			}
		}

		return nil
	}); err != nil {
		return fmt.Errorf("failed to walk directory: %w", err)
	}

	return nil
}

// Debounce returns a handler that debounces rapid events
func Debounce(handler Handler, duration time.Duration) Handler {
	var mu sync.Mutex
	timer := time.NewTimer(duration)
	pending := false
	var lastEvent Event

	return func(e Event) {
		mu.Lock()
		defer mu.Unlock()

		lastEvent = e
		if !pending {
			pending = true
			go func() {
				time.Sleep(duration)
				mu.Lock()
				defer mu.Unlock()
				if pending {
					handler(lastEvent)
					pending = false
				}
			}()
		} else {
			// Reset timer
			timer.Stop()
			timer = time.NewTimer(duration)
		}
	}
}

// RateLimit returns a handler that rate-limits events
func RateLimit(handler Handler, maxEvents int, window time.Duration) Handler {
	events := make([]Event, 0, maxEvents)
	var mu sync.Mutex

	go func() {
		ticker := time.NewTicker(window)
		for range ticker.C {
			mu.Lock()
			if len(events) > 0 {
				handler(events[0]) // Or batch them
				events = events[:0]
			}
			mu.Unlock()
		}
	}()

	return func(e Event) {
		mu.Lock()
		defer mu.Unlock()

		if len(events) < maxEvents {
			events = append(events, e)
		}
	}
}

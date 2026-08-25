# Direnv-TS Specification

## Concept & Vision

A robust, enterprise-ready TypeScript application that provides directory-based environment variable management. When you enter a directory containing an `.envrc` or `.env` file, environment variables are automatically loaded. When you leave, they're unloaded. The tool operates as a daemon that monitors directory changes and manages environment state, designed for secure and predictable behavior in production environments.

## Design Language

### Aesthetic Direction
Clean, professional terminal output with clear visual hierarchy. Uses ASCII-based status indicators and structured formatting suitable for enterprise DevOps tooling.

### Color Palette (ANSI)
- **Success/Allowed**: `#00AA00` (green)
- **Warning/Pending**: `#FFAA00` (amber)
- **Error/Blocked**: `#FF4444` (red)
- **Info/Neutral**: `#888888` (gray)
- **Active/Highlight**: `#00AAAA` (cyan)
- **Background**: Default terminal

### Typography
- Monospace output throughout (terminal-native)
- Status symbols: `✓` (loaded), `△` (pending), `✗` (blocked), `○` (inactive)

### Visual Assets
- ASCII box-drawing characters for structured output
- Status indicators for each managed directory
- Clear separation between environment variable key-value pairs

## Architecture

### Core Components

1. **Environment Manager** (`EnvManager`)
   - Parses `.envrc` and `.env` files
   - Manages environment variable lifecycle
   - Tracks variable origins for cleanup

2. **Directory Monitor** (`DirectoryMonitor`)
   - Tracks current working directory
   - Detects directory changes via polling or file watching
   - Maintains directory stack for nested contexts

3. **File Parser** (`EnvFileParser`)
   - Supports `.envrc` (bash-like syntax) and `.env` (KEY=VALUE) formats
   - Variable expansion with `$VAR` and `${VAR}` syntax
   - Includes support for `export` keyword
   - Comment support (`#` lines)

4. **Security Manager** (`SecurityManager`)
   - Maintains allowlist of approved `.envrc` files (by hash)
   - Prompts for approval of new/unmodified files
   - Stores approval state in `.direnv-approved` config

5. **CLI Interface** (`CLI`)
   - Interactive approval workflow
   - Status display commands
   - Manual allow/block operations
   - Daemon mode and one-shot mode

### Data Flow

```
[Directory Change] 
    → [Monitor detects change]
    → [Check for .envrc/.env]
    → [Verify approval status]
    → [Parse if approved]
    → [Compute diff from previous state]
    → [Unload old vars, load new vars]
    → [Output status]
```

## Features & Interactions

### Core Features

1. **Automatic Environment Loading**
   - Detects `.envrc` and `.env` files in current directory
   - Loads on directory entry, unloads on exit
   - Supports nested directory hierarchy (inherits from parent, can override)

2. **Variable Expansion**
   - Supports `$VAR` and `${VAR}` syntax
   - Cross-variable references: `FOO=bar`, `BAR=${FOO}baz`
   - Supports default values: `${VAR:-default}`

3. **Security Model**
   - Each `.envrc` file has approval state (approved/pending/blocked)
   - Approval based on file content hash (SHA-256)
   - Approval persists across sessions
   - `direnv allow <path>` and `direnv block <path>` commands

4. **Daemon Mode**
   - Runs as background process
   - Monitors directory changes continuously
   - Outputs environment diff to stdout in parseable format
   - Integrates with shell via `eval $(direnv export)`

5. **One-Shot Mode**
   - Loads env for specified directory without daemon
   - Useful for scripts and CI/CD pipelines

### CLI Commands

| Command | Description |
|---------|-------------|
| `direnv status` | Show current state and loaded environments |
| `direnv allow <path>` | Approve a `.envrc` file |
| `direnv block <path>` | Block a `.envrc` file |
| `direnv export [json|shell|export]` | Output environment in format |
| `direnv load <path>` | Load env from directory (one-shot) |
| `direnv unload <path>` | Unload env from directory |
| `direnv diff` | Show environment variable changes |
| `direnv edit <path>` | Open `.envrc` in editor for path |
| `direnv revoke` | Revoke all approvals |
| `daemon` | Start daemon mode |

### Edge Cases

- **Missing file**: Silently skip, no error
- **Syntax error in .envrc**: Report error, do not load, keep previous state
- **Circular variable reference**: Detect and report error
- **Permission denied**: Report error with path
- **No .envrc in directory**: Unload any previously loaded variables from that directory
- **Multiple .envrc files**: Directory's own takes precedence over parents

## Technical Approach

### Stack
- **Language**: TypeScript 5.x with strict mode
- **Runtime**: Node.js 18+ (ESM modules)
- **Testing**: Vitest
- **Build**: tsup for bundled output

### File Structure

```
direnv-ts/
├── src/
│   ├── index.ts           # Main entry
│   ├── cli.ts             # CLI interface
│   ├── commands/
│   │   ├── status.ts
│   │   ├── allow.ts
│   │   ├── block.ts
│   │   ├── export.ts
│   │   ├── load.ts
│   │   └── daemon.ts
│   ├── core/
│   │   ├── env-manager.ts
│   │   ├── directory-monitor.ts
│   │   ├── env-file-parser.ts
│   │   └── security-manager.ts
│   ├── utils/
│   │   ├── hash.ts
│   │   ├── logger.ts
│   │   └── diff.ts
│   └── types.ts
├── tests/
│   ├── parser.test.ts
│   ├── env-manager.test.ts
│   └── security.test.ts
├── package.json
├── tsconfig.json
└── SPEC.md
```

### Configuration

- **Config file**: `~/.config/direnv-ts/config.json`
- **Approval store**: `~/.config/direnv-ts/approved.json`
- **Log file**: `~/.config/direnv-ts/direnv.log`

### Output Formats

**Shell (default)**:
```bash
export FOO="bar"
export BAZ="qux"
```

**JSON**:
```json
{
  "FOO": "bar",
  "BAZ": "qux"
}
```

**Export** (for eval):
```bash
declare -x FOO="bar"
declare -x BAZ="qux"
```

## Quality Requirements

- 100% TypeScript strict mode compliance
- Comprehensive error handling with typed errors
- Structured logging with timestamps and levels
- Unit tests with >80% coverage
- Zero external runtime dependencies (pure Node.js)
- ESM modules throughout

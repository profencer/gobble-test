# Envdir

Enterprise-grade environment variable manager for directories, inspired by direnv.

## Overview

Envdir automatically loads and unloads environment variables based on the current directory. When you enter a directory containing a `.envrc` file, the variables are loaded into your shell environment. When you leave, they're automatically unloaded.

## Features

- **Automatic Loading/Unloading**: Seamlessly manage environment variables per-directory
- **Security First**: Allow/deny mechanism prevents unauthorized .envrc execution
- **Shell Integration**: Generate hooks for bash, zsh, fish, and PowerShell
- **Path Interpolation**: Use `${PATH:1:-default}` style variable expansion
- **Conditional Logic**: Support for `if`, `else`, `elif`, and `fi` directives
- **File Watching**: Automatic reload on .envrc changes
- **Variable Exports**: Support for `export` prefix
- **Comments**: C-style comments and `#` shell-style comments

## Installation

```bash
# From source
git clone https://github.com/your-org/envdir.git
cd envdir
npm install
npm run build

# Make the CLI accessible
ln -s "$(pwd)/bin/envdir.js" /usr/local/bin/envdir
```

## Quick Start

```bash
# Create a .envrc file in your project
echo 'export NODE_ENV=development
export API_URL=https://api.example.com' > .envrc

# Allow the .envrc (security feature)
envdir allow .

# See the current status
envdir status

# Generate shell hook for your shell
envdir hook bash >> ~/.bashrc
source ~/.bashrc
```

## CLI Commands

### `envdir allow <path>`
Allow a .envrc file to be executed. By default, .envrc files are blocked for security.

```bash
envdir allow .
envdir allow /path/to/project
```

### `envdir deny <path>`
Remove a .envrc from the allow list. It will be blocked from executing.

```bash
envdir deny .
envdir deny /path/to/project
```

### `envdir status [path]`
Show the current status of .envrc files and loaded variables.

```bash
envdir status           # Current directory
envdir status /path     # Specific path
envdir status --json    # JSON output
```

### `envdir clear`
Clear all loaded environment variables.

```bash
envdir clear
```

### `envdir export [path]`
Export the current environment variables to stdout in shell format.

```bash
eval "$(envdir export)"
eval "$(envdir export /path/to/project)"
```

### `envdir hook <shell>`
Generate shell hook code for automatic loading/unloading.

```bash
# Bash
envdir hook bash

# Zsh
envdir hook zsh

# Fish
envdir hook fish

# PowerShell
envdir hook pwsh
```

### `envdir check [path]`
Validate a .envrc file without loading it.

```bash
envdir check .envrc
```

### `envdir reload`
Reload all .envrc files in the current directory tree.

```bash
envdir reload
```

### `envdir watch [path]`
Watch a directory for .envrc changes and reload automatically.

```bash
envdir watch .
envdir watch /path/to/project
```

### `envdir version`
Show the version number.

```bash
envdir version
```

### `envdir help`
Show help information.

```bash
envdir help
envdir help allow
```

## .envrc Syntax

### Basic Variable Assignment
```bash
# Simple assignment
FOO=bar

# With quotes (single or double)
NAME="Hello World"
PATH='/usr/local/bin'

# Export prefix
export DATABASE_URL=postgres://localhost:5432/mydb
```

### Variable Expansion
```bash
# Reference other variables
BASE_DIR=/opt/myapp
LOG_DIR=$BASE_DIR/logs
CONFIG_PATH="${BASE_DIR}/config"

# Default values
USER_HOME=${HOME:-/home/default}
PORT=${PORT:-3000}
```

### Comments
```bash
# This is a comment
FOO=bar  # This is also a comment

/*
 * C-style multi-line
 * comments are supported
 */
```

### Conditional Logic
```bash
# If statement
if [ -f ".env.local" ]; then
    source .env.local
fi

# If-else
if [ "$NODE_ENV" = "production" ]; then
    export LOG_LEVEL=warn
else
    export LOG_LEVEL=debug
fi

# Elif
if [ "$ENV" = "dev" ]; then
    export API_URL=http://localhost:3000
elif [ "$ENV" = "staging" ]; then
    export API_URL=https://staging.example.com
else
    export API_URL=https://api.example.com
fi
```

### Path Operations
```bash
# Prepend to PATH
PATH_add bin

# Prepend to MANPATH
MANPATH_add man

# Prepend to LD_LIBRARY_PATH
LPATH_add lib
```

### Layout Functions
```bash
# Add directory to PATH
PATH_add ./node_modules/.bin

# Change directory (auto-reversed on exit)
layout nodejs
layout python3
layout go

# Use a specific .env file
source_env .env.production
```

### Special Commands
```bash
# Show warning
warn "This is a warning message"

# Show debug output (when TRACE=1)
trace "Debug info"

# Upper/lowercase operations
upper upper_var = "value"
lower LOWER_VAR = "VALUE"
```

## Configuration

Envdir stores its configuration in `~/.config/envdir/config.json`:

```json
{
  "allowFile": ".envdir-allow",
  "watchDelay": 100,
  "maxDepth": 10,
  "logLevel": "info",
  "shellHookTimeout": 5000
}
```

### Configuration Options

| Option | Default | Description |
|--------|---------|-------------|
| `allowFile` | `.envdir-allow` | Name of the allow file per directory |
| `watchDelay` | `100` | Delay (ms) before reloading after changes |
| `maxDepth` | `10` | Maximum directory depth to search for .envrc |
| `logLevel` | `info` | Logging level: trace, debug, info, warn, error |
| `shellHookTimeout` | `5000` | Timeout (ms) for shell hook generation |

## Shell Integration

### Bash

Add to `~/.bashrc`:
```bash
eval "$(envdir hook bash)"
```

### Zsh

Add to `~/.zshrc`:
```bash
eval "$(envdir hook zsh)"
```

### Fish

Add to `~/.config/fish/config.fish`:
```fish
envdir hook fish | source
```

### PowerShell

Add to `~/.config/powershell/profile.ps1`:
```powershell
Invoke-Expression (& envdir hook pwsh)
```

## Security

### Allow/Deny Mechanism

For security, envdir will not execute `.envrc` files unless explicitly allowed:

1. **Block by default**: All `.envrc` files are blocked until explicitly allowed
2. **Per-directory allow**: Use `envdir allow <path>` to allow a specific directory
3. **Allow file storage**: Allow status is stored in a `.envdir-allow` file (gitignored)
4. **Path validation**: Only allows files within the specified directory tree

### Trust Verification

When you run `envdir allow`, the file is scanned for potentially dangerous operations:
- External commands (`$(...)`, `` `...` ``)
- File operations (`>`, `>>`, `<`)
- Network operations
- Environment variable manipulation

If any suspicious patterns are found, you'll be prompted for confirmation.

## API Reference

### Programmatic Usage

```typescript
import { 
  EnvrcParser, 
  EnvironmentManager, 
  AllowDenyRegistry 
} from 'envdir';

// Parse a .envrc file
const parser = new EnvrcParser();
const result = await parser.parse('/path/to/.envrc');

// Check if allowed
const registry = new AllowDenyRegistry();
const isAllowed = await registry.isAllowed('/path/to/.envrc');

// Allow a file
await registry.allow('/path/to/.envrc');

// Load environment variables
const manager = new EnvironmentManager(registry);
const loadResult = await manager.load('/path/to/project');

// Get loaded variables
const variables = manager.getLoadedVariables();
console.log(variables);
```

## Troubleshooting

### Variables not loading

1. Check if the directory is allowed: `envdir status`
2. Verify the `.envrc` syntax: `envdir check .envrc`
3. Check for errors: `RUST_BACKTRACE=1 envdir status --verbose`

### Infinite loop or hang

1. Check for circular references in `.envrc` files
2. Ensure `layout` functions don't call each other
3. Try disabling watch mode temporarily

### Permission denied

1. Ensure the allow file is writable: `chmod +w .envdir-allow`
2. Check directory permissions
3. Try running with elevated privileges (not recommended for production)

## Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Build for production
npm run build

# Lint and format
npm run lint
npm run format
```

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT License - see [LICENSE](LICENSE) for details.

## Acknowledgments

- Inspired by [direnv](https://direnv.net/) by @zimbatm
- Built with TypeScript for type safety
- Uses [chokidar](https://github.com/paulmillr/chokidar) for file watching

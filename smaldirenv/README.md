# smaldirenv

A small, simple direnv clone written in Python. Automatically loads and unloads
environment variables depending on the current directory.

## Features

- Loads `.envrc` files when entering directories
- Security: `.envrc` files must be explicitly allowed
- Variable expansion: `${VAR}` and `$VAR` syntax
- Standard library with `path_add`, `path_remove`, and `has` functions

## Installation

```bash
chmod +x install.sh
./install.sh
source ~/.bashrc  # or restart your terminal
```

## Usage

### Commands

```bash
smaldirenv allow [.envrc]   # Allow an .envrc file to be loaded
smaldirenv deny [.envrc]    # Block an .envrc file
smaldirenv export           # Export env vars for current directory
smaldirenv status           # Show status of .envrc in current dir
smaldirenv stdlib           # Show standard library functions
smaldirenv hook             # Show shell hook code
smaldirenv version          # Show version
```

### Example .envrc

```bash
# Simple variables
FOO=bar
DATABASE_URL=postgres://localhost/mydb

# With spaces
GREETING="Hello, World!"

# Export (optional keyword)
export API_KEY=secret123

# Reference other variables
COMBINED="${FOO}-suffix"

# Add to PATH
path_add /path/to/bin
```

## How it works

1. When you `cd` into a directory, smaldirenv searches for a `.envrc` file
   by walking up the directory tree
2. If found, it checks if the file's hash is in the allowed list
3. If allowed, it loads the variables and exports them to the shell
4. When you leave, the variables remain (this is a simplification from direnv)

## Security

Unlike full direnv, this implementation doesn't automatically unload variables
when leaving directories. For full direnv functionality, install the real
[direnv](https://direnv.net/).

## License

MIT

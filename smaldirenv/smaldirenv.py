#!/usr/bin/env python3
"""
smaldirenv - A small, simple direnv clone in Python

Loads environment variables from .envrc files when entering directories.
"""

import os
import sys
import hashlib
import stat
import re
import argparse
from pathlib import Path
from typing import Dict, Optional

# Config directory for storing allowed hashes
CONFIG_DIR = Path.home() / ".config" / "smaldirenv"
ALLOWED_FILE = CONFIG_DIR / "allowed_hashes"

# Standard .envrc filename
ENVRC_NAME = ".envrc"


def ensure_config_dir():
    """Ensure the config directory exists."""
    CONFIG_DIR.mkdir(parents=True, exist_ok=True)


def get_file_hash(filepath: Path) -> str:
    """Get SHA256 hash of a file."""
    if not filepath.exists():
        return ""
    sha256 = hashlib.sha256()
    with open(filepath, 'rb') as f:
        sha256.update(f.read())
    return sha256.hexdigest()


def get_allowed_hashes() -> set:
    """Get set of allowed file hashes."""
    ensure_config_dir()
    allowed = set()
    if ALLOWED_FILE.exists():
        with open(ALLOWED_FILE, 'r') as f:
            for line in f:
                line = line.strip()
                if line:
                    allowed.add(line)
    return allowed


def add_allowed_hash(hash_val: str):
    """Add a hash to the allowed list."""
    ensure_config_dir()
    allowed = get_allowed_hashes()
    allowed.add(hash_val)
    with open(ALLOWED_FILE, 'w') as f:
        for h in sorted(allowed):
            f.write(h + '\n')


def is_allowed(filepath: Path) -> bool:
    """Check if an .envrc file is in the allowed list."""
    file_hash = get_file_hash(filepath)
    if not file_hash:
        return False
    return file_hash in get_allowed_hashes()


def allow(filepath: Path):
    """Allow an .envrc file by adding its hash to the allow list."""
    if not filepath.exists():
        print(f"Error: {filepath} does not exist", file=sys.stderr)
        sys.exit(1)
    
    file_hash = get_file_hash(filepath)
    add_allowed_hash(file_hash)
    print(f"Allowed {filepath}")


def deny(filepath: Path):
    """Remove an .envrc file from the allowed list."""
    ensure_config_dir()
    file_hash = get_file_hash(filepath)
    allowed = get_allowed_hashes()
    
    if file_hash in allowed:
        allowed.remove(file_hash)
        with open(ALLOWED_FILE, 'w') as f:
            for h in sorted(allowed):
                f.write(h + '\n')
        print(f"Denied {filepath}")
    else:
        print(f"{filepath} was not in the allow list")


def expand_variables(content: str, env: Dict[str, str]) -> str:
    """Expand ${VAR} and $VAR style variables in the content."""
    # Pattern for ${VAR} or $VAR
    pattern = r'\$\{([^}]+)\}|\$([A-Za-z_][A-Za-z0-9_]*)'
    
    def replacer(match):
        var_name = match.group(1) or match.group(2)
        return env.get(var_name, match.group(0))
    
    return re.sub(pattern, replacer, content)


def load_envrc(filepath: Path, env: Dict[str, str]) -> Dict[str, str]:
    """Load environment variables from an .envrc file."""
    result_env = env.copy()
    
    with open(filepath, 'r') as f:
        for line_num, line in enumerate(f, 1):
            line = line.strip()
            
            # Skip empty lines and comments
            if not line or line.startswith('#'):
                continue
            
            # Handle export VAR=value
            if line.startswith('export '):
                line = line[7:]
            
            # Parse KEY=value
            if '=' in line:
                # Split on first = only
                key, _, value = line.partition('=')
                key = key.strip()
                value = value.strip()
                
                # Remove surrounding quotes
                if (value.startswith('"') and value.endswith('"')) or \
                   (value.startswith("'") and value.endswith("'")):
                    value = value[1:-1]
                
                # Expand variables in value
                value = expand_variables(value, result_env)
                
                result_env[key] = value
            else:
                print(f"Warning: Invalid line {line_num} in {filepath}: {line}", 
                      file=sys.stderr)
    
    return result_env


def generate_export_output(old_env: Dict[str, str], new_env: Dict[str, str]) -> str:
    """Generate shell commands to export the new environment variables."""
    output = []
    
    # Find new or changed variables
    for key, value in new_env.items():
        if key not in old_env or old_env[key] != value:
            # Escape single quotes for shell
            escaped_value = value.replace("'", "'\\''")
            output.append(f"export {key}='{escaped_value}'")
    
    # Find removed variables
    for key in old_env:
        if key not in new_env:
            output.append(f"unset {key}")
    
    return '\n'.join(output)


def generate_shell_hook() -> str:
    """Generate the shell hook code to add to .bashrc/.zshrc."""
    hook = '''
# smaldirenv shell hook
smaldirenv_eval() {
    if command -v smaldirenv >/dev/null 2>&1; then
        eval "$(smaldirenv stdlib)"
        eval "$(smaldirenv export)"
    fi
}
PROMPT_COMMAND="${PROMPT_COMMAND:+$PROMPT_COMMAND ;}smaldirenv_eval"
'''
    return hook


def stdlib() -> str:
    """Output standard library functions for .envrc files."""
    output = '''
# smaldirenv stdlib
path_add() {
    local new_path="${1}"
    if [ -d "$new_path" ] && [[ ":$PATH:" != *":$new_path:"* ]]; then
        export PATH="$new_path:$PATH"
    fi
}

path_remove() {
    local remove_path="${1}"
    export PATH=$(echo "$PATH" | tr ':' '\\n' | grep -v "^${remove_path}$" | tr '\\n' ':' | sed 's/:$//')
}

has() {
    command -v "$1" >/dev/null 2>&1
}
'''
    return output


def export_cmd(target_dir: Optional[Path] = None) -> str:
    """Export environment variables for the current directory."""
    if target_dir is None:
        target_dir = Path.cwd()
    
    # Find .envrc by walking up the directory tree
    envrc_path = None
    current = target_dir.resolve()
    
    while True:
        candidate = current / ENVRC_NAME
        if candidate.exists() and candidate.is_file():
            envrc_path = candidate
            break
        parent = current.parent
        if parent == current:
            # Reached root
            break
        current = parent
    
    if envrc_path is None:
        return ''
    
    # Check if allowed
    if not is_allowed(envrc_path):
        print(f"smaldirenv: {envrc_path} is blocked. Run `smaldirenv allow` to approve it.", 
              file=sys.stderr)
        return ''
    
    # Load the environment
    current_env = os.environ.copy()
    new_env = load_envrc(envrc_path, current_env)
    
    return generate_export_output(current_env, new_env)


def status_cmd(target_dir: Optional[Path] = None) -> str:
    """Show the status of .envrc in the current directory."""
    if target_dir is None:
        target_dir = Path.cwd()
    
    # Find .envrc
    envrc_path = target_dir / ENVRC_NAME
    
    if not envrc_path.exists():
        return f"No .envrc found in {target_dir}"
    
    allowed = is_allowed(envrc_path)
    file_hash = get_file_hash(envrc_path)
    
    status = "allowed" if allowed else "blocked"
    return f".envrc found: {envrc_path}\nStatus: {status}\nHash: {file_hash[:16]}..."


def main():
    parser = argparse.ArgumentParser(
        description='smaldirenv - A small direnv clone',
        prog='smaldirenv'
    )
    
    subparsers = parser.add_subparsers(dest='command', help='Commands')
    
    # allow command
    allow_parser = subparsers.add_parser('allow', help='Allow an .envrc file')
    allow_parser.add_argument('file', nargs='?', default='.envrc', 
                              help='Path to .envrc file (default: .envrc)')
    
    # deny command
    deny_parser = subparsers.add_parser('deny', help='Deny an .envrc file')
    deny_parser.add_argument('file', nargs='?', default='.envrc',
                             help='Path to .envrc file (default: .envrc)')
    
    # export command
    export_parser = subparsers.add_parser('export', help='Export environment for current dir')
    export_parser.add_argument('dir', nargs='?', default='.',
                               help='Directory to check (default: .)')
    
    # status command
    status_parser = subparsers.add_parser('status', help='Show status of .envrc')
    status_parser.add_argument('dir', nargs='?', default='.',
                              help='Directory to check (default: .)')
    
    # stdlib command
    subparsers.add_parser('stdlib', help='Output standard library functions')
    
    # hook command
    hook_parser = subparsers.add_parser('hook', help='Output shell hook code')
    hook_parser.add_argument('shell', nargs='?', default='bash',
                             choices=['bash', 'zsh'],
                             help='Shell type (default: bash)')
    
    # version
    subparsers.add_parser('version', help='Show version')
    
    args = parser.parse_args()
    
    if args.command is None:
        parser.print_help()
        sys.exit(0)
    
    if args.command == 'allow':
        allow(Path(args.file))
    elif args.command == 'deny':
        deny(Path(args.file))
    elif args.command == 'export':
        output = export_cmd(Path(args.dir))
        print(output)
    elif args.command == 'status':
        print(status_cmd(Path(args.dir)))
    elif args.command == 'stdlib':
        print(stdlib())
    elif args.command == 'hook':
        print(generate_shell_hook())
    elif args.command == 'version':
        print("smaldirenv 0.1.0")


if __name__ == '__main__':
    main()

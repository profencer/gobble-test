#!/bin/bash
# Install script for smaldirenv

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_DIR="${HOME}/.local/bin"

# Create bin directory if needed
mkdir -p "$BIN_DIR"

# Copy the script
cp "$SCRIPT_DIR/smaldirenv.py" "$BIN_DIR/smaldirenv"
chmod +x "$BIN_DIR/smaldirenv"

# Add hook to shell rc files
setup_hook() {
    local rc_file="$1"
    local hook_line='eval "$(smaldirenv stdlib)"'
    local eval_line='eval "$(smaldirenv export)"'
    
    # Check if already in rc file
    if ! grep -q "smaldirenv" "$rc_file" 2>/dev/null; then
        echo "" >> "$rc_file"
        echo "# smaldirenv" >> "$rc_file"
        echo "$hook_line" >> "$rc_file"
        echo "$eval_line" >> "$rc_file"
        echo "Added hook to $rc_file"
    else
        echo "Hook already present in $rc_file"
    fi
}

# Setup for bash
if [ -f "$HOME/.bashrc" ]; then
    setup_hook "$HOME/.bashrc"
fi

# Setup for zsh
if [ -f "$HOME/.zshrc" ]; then
    setup_hook "$HOME/.zshrc"
fi

echo ""
echo "smaldirenv installed to $BIN_DIR"
echo "Please restart your shell or run: source ~/.bashrc"
echo ""
echo "To use manually:"
echo "  smaldirenv allow        # Allow current .envrc"
echo "  smaldirenv export       # Export env vars"
echo "  smaldirenv status       # Check status"

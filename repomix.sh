#!/usr/bin/env bash

# --- CONFIGURATION ---
# Define patterns to ignore (passed to grep -v)
IGNORE_PATTERNS="node_modules|\.git|package-lock\.json|dist|build|\.DS_Store|repo-packed\.txt|pack-repo\.sh"

# Binary extensions to skip
BINARY_EXTENSIONS="png|jpg|jpeg|gif|ico|pdf|zip|tar|gz|mp4|mov|exe|dll"

# Determine target and output
TARGET_DIR="${1:-.}"
OUTPUT_FILE="$(pwd)/repo-packed.txt"

# Convert target to absolute path
TARGET_DIR=$(cd "$TARGET_DIR" && pwd)

echo "Packing directory: $TARGET_DIR..."
echo "Output will be saved to: $OUTPUT_FILE"

# --- STEP 1: GENERATE THE REPOSITORY MAP ---
echo "🗺️  Generating repository map..."

# This function uses find and sed to draw a neat ASCII tree structure
generate_tree() {
    cd "$TARGET_DIR" || return
    find . -not -path '*/.*' | grep -vE "$IGNORE_PATTERNS" | sort | sed -e 's/^\.\///' -e 's/\/[^\/]*$/|--&/' -e 's/\/[^\/]*$/|--&/' -e 's/\([^|]\)\//\1   /g' -e 's/|--\//|--/'
}

# Start the output file with a header and the map
cat << EOF > "$OUTPUT_FILE"
#############
# REPOSITORY PACK
# Generated on: $(date -u +"%Y-%m-%dT%H:%M:%SZ")
#############

================================================================
REPOSITORY MAP
================================================================
$(generate_tree)

================================================================
FILE CONTENTS
================================================================
EOF

# --- STEP 2: PACK THE FILE CONTENTS ---
find "$TARGET_DIR" -type f | grep -vE "$IGNORE_PATTERNS" | while read -r filepath; do
    
    # Get relative path for the output label
    relative_path="${filepath#$TARGET_DIR/}"
    
    # Get file extension for markdown syntax highlighting
    ext="${filepath##*.}"
    if [ "$ext" = "$filepath" ]; then
        ext="text"
    fi

    # Skip known binary extensions
    if echo "$ext" | grep -qE "^($BINARY_EXTENSIONS)$"; then
        continue
    fi

    # Fallback safety check for binary content
    if file_type=$(file --mime-type -b "$filepath" 2>/dev/null); then
        if [[ ! "$file_type" =~ ^text/ && ! "$file_type" =~ application/json && ! "$file_type" =~ application/javascript ]]; then
            echo "⏭️  Skipping binary file: $relative_path"
            continue
        fi
    fi

    # Append content with clear formatting
    echo -e "\n--- START OF FILE: $relative_path ---" >> "$OUTPUT_FILE"
    echo "\`\`\`$ext" >> "$OUTPUT_FILE"
    cat "$filepath" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE" 
    echo "\`\`\`" >> "$OUTPUT_FILE"
    echo "--- END OF FILE: $relative_path ---" >> "$OUTPUT_FILE"

    echo "✓ Packed: $relative_path"
done

echo -e "\n🎉 Success! Everything packed into: $OUTPUT_FILE"
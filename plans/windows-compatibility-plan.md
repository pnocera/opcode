# Windows Compatibility Plan for opcode

## Critical Windows npm Insights
- `where claude` returns empty on Windows because npm creates `claude.cmd` files, not `claude`
- npm global installations go to a prefix directory that can be configured in:
  - Node.js installation npmrc
  - User's `.npmrc` file (e.g., `C:\Users\{username}\.npmrc`)
- Example: `prefix=e:\npm` means `claude.cmd` will be in `e:\npm`

## Issues Found - Detailed Analysis

### 1. Hardcoded Path Separators
**Frontend (TypeScript)**:
- `src/components/AgentExecution.tsx:742` - `projectPath.split('/').pop()`
- `src/components/ClaudeVersionSelector.tsx:219` - `path.split('/').pop()`
- `src/components/FilePicker.optimized.tsx:274` - `currentPath.split('/').slice(0, -1).join('/')`
- `src/components/ProjectList.tsx:40,54` - Multiple `path.split('/')`
- `src/components/TabContent.tsx` - 10+ instances of `path.split('/')`
- `src/components/ToolWidgets.tsx` - Multiple path operations
- `src/components/UsageDashboard.original.tsx:386` - Path splitting

**Backend (Rust)**:
- `src-tauri/src/commands/claude.rs:183` - `encoded.replace('-', "/")`
- `src-tauri/src/commands/claude.rs:425` - `path.replace('/', "-")`
- Path construction using `.join()` without considering Windows separators

### 2. Unix-specific Paths and Commands
**Binary Search Paths**:
- `/usr/local/bin/claude`
- `/opt/homebrew/bin/claude`
- `/usr/bin/claude`
- `~/.nvm/versions/node/`
- `~/.npm-global/bin/`

**Shell Commands**:
- `which` command (Windows needs `where`)
- Unix commands in checkpoint: `touch`, `sed`, `awk`
- Home directory via `$HOME` instead of proper Windows env vars

### 3. Windows npm/Claude CLI Specifics
- npm creates `claude.cmd` files on Windows, not `claude`
- npm prefix is configurable via `.npmrc`
- Default Windows npm location: `%APPDATA%\npm`
- Custom locations like `e:\npm` are common

### 4. File System Assumptions
- Comments mention `~/.claude/projects` directory
- Path encoding assumes forward slashes
- No handling of Windows drive letters (C:\, D:\, etc.)

## Implementation Plan

### Phase 1: Windows Binary Detection
1. **Update `try_which_command()`**:
   ```rust
   // Use platform-specific command
   let cmd = if cfg!(target_os = "windows") { "where" } else { "which" };
   let args = if cfg!(target_os = "windows") { 
       vec!["claude.cmd", "claude"] 
   } else { 
       vec!["claude"] 
   };
   ```

2. **Create `find_windows_npm_prefix()`**:
   - Run `npm config get prefix` to get npm global directory
   - Check user's `.npmrc` file at `C:\Users\{username}\.npmrc`
   - Fall back to `%APPDATA%\npm`
   - Returns the directory where global npm packages are installed

3. **Create `find_windows_installations()` that checks**:
   - npm prefix directory for `claude.cmd`
   - `%APPDATA%\npm\` (default npm global on Windows)
   - `%LOCALAPPDATA%\npm\`
   - `%PROGRAMFILES%\nodejs\` 
   - User-configured npm prefix from `.npmrc`
   - Common custom paths like `C:\npm\`, `D:\npm\`, `E:\npm\`

### Phase 2: Cross-Platform Path Handling
1. **Create `src/lib/pathUtils.ts`**:
   ```typescript
   export const isWindows = () => navigator.platform.includes('Win');
   export const pathSeparator = () => isWindows() ? '\\' : '/';
   export const splitPath = (path: string) => path.split(/[/\\]/);
   export const joinPath = (...parts: string[]) => parts.join(pathSeparator());
   export const getBasename = (path: string) => splitPath(path).pop() || '';
   export const getDirname = (path: string) => {
     const parts = splitPath(path);
     return parts.slice(0, -1).join(pathSeparator());
   };
   ```

2. **Update all TypeScript files** - Replace:
   - `path.split('/')` → `splitPath(path)`
   - `path.split('/').pop()` → `getBasename(path)`
   - Manual path joining → `joinPath(...)`

3. **Backend path handling**:
   - Use `std::path::MAIN_SEPARATOR` for path separators
   - Replace string operations with `PathBuf` methods
   - Use `dirs::home_dir()` instead of `$HOME`
   - Add `.cmd` extension checks on Windows

### Phase 3: Fix Project ID Encoding
```rust
// In claude.rs
fn encode_project_id(path: &str) -> String {
    // Handle Windows drive letters
    let normalized = if cfg!(target_os = "windows") {
        path.replace(":\\", "-drive-")
            .replace('\\', "-")
            .replace('/', "-")
    } else {
        path.replace('/', "-")
    };
    normalized
}
```

### Phase 4: Platform-Specific Commands
Update checkpoint manager to handle Windows commands:
```rust
let safe_commands = if cfg!(target_os = "windows") {
    vec!["echo", "copy", "move", "del", "type", "npm", "yarn", "pnpm", "bun"]
} else {
    vec!["echo", "cat", "cp", "mv", "rm", "touch", "sed", "awk", "npm", "yarn", "pnpm", "bun"]
};
```

### Phase 5: MCP Configuration Paths
Update MCP import to check Windows Claude Desktop location:
```rust
let config_path = if cfg!(target_os = "windows") {
    dirs::config_dir()
        .map(|d| d.join("Claude").join("claude_desktop_config.json"))
} else if cfg!(target_os = "macos") {
    dirs::home_dir()
        .map(|d| d.join("Library/Application Support/Claude/claude_desktop_config.json"))
} else {
    dirs::config_dir()
        .map(|d| d.join("Claude/claude_desktop_config.json"))
};
```

## Key Files to Modify

### High Priority (Binary Detection):
1. `src-tauri/src/claude_binary.rs` - Complete overhaul for Windows
2. `src-tauri/src/commands/claude.rs` - Fix path encoding

### High Priority (Path Handling):
3. `src/lib/pathUtils.ts` (new file)
4. All TypeScript components with path operations (15+ files):
   - `src/components/AgentExecution.tsx`
   - `src/components/ClaudeVersionSelector.tsx`
   - `src/components/FilePicker.optimized.tsx`
   - `src/components/ProjectList.tsx`
   - `src/components/TabContent.tsx`
   - `src/components/ToolWidgets.tsx`
   - `src/components/UsageDashboard.original.tsx`

### Medium Priority:
5. `src-tauri/src/checkpoint/manager.rs` - Platform commands
6. `src-tauri/src/commands/mcp.rs` - Config paths

## Priority Order
1. **Critical**: Fix Claude binary detection (Phase 1)
2. **High**: Fix path handling (Phase 2 & 3)
3. **Medium**: Update platform-specific commands (Phase 4)
4. **Medium**: Fix MCP configuration paths (Phase 5)
5. **Low**: Additional testing and edge cases

## Implementation Checklist
- [ ] Create find_windows_npm_prefix() function in claude_binary.rs
- [ ] Update try_which_command() for Windows support
- [ ] Create find_windows_installations() function
- [ ] Create pathUtils.ts for cross-platform path handling
- [ ] Update frontend components to use pathUtils
- [ ] Fix project ID encoding in claude.rs
- [ ] Update checkpoint manager for Windows commands
- [ ] Fix MCP configuration paths for Windows
- [ ] Test Claude binary detection on Windows with various npm configurations
- [ ] Verify path handling works with Windows paths containing spaces
- [ ] Test with custom npm prefix configurations
- [ ] Ensure all file operations handle Windows paths correctly

This comprehensive plan addresses all Linux-specific assumptions and ensures opcode works properly on Windows, regardless of npm configuration.
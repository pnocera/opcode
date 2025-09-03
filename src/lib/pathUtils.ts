import { platform } from '@tauri-apps/plugin-os';

export const isWindows = () => platform() === 'windows';

export const normalizePath = (path: string): string => {
  if (!path) return path;
  
  if (isWindows()) {
    // Convert forward slashes to backslashes on Windows
    return path.replace(/\//g, '\\');
  }
  
  // Keep as-is on Unix-like systems
  return path;
};

export const toUnixPath = (path: string): string => {
  if (!path) return path;
  
  // Always convert to Unix-style paths (forward slashes)
  return path.replace(/\\/g, '/');
};

export const joinPath = (...parts: string[]): string => {
  const separator = isWindows() ? '\\' : '/';
  
  // Filter out empty parts and join with the appropriate separator
  const joined = parts
    .filter(part => part && part.length > 0)
    .join(separator);
  
  // Normalize the result
  return normalizePath(joined);
};

export const getExecutableName = (name: string): string => {
  if (isWindows() && !name.endsWith('.exe')) {
    return `${name}.exe`;
  }
  return name;
};

export const getShellCommand = (): string => {
  return isWindows() ? 'cmd.exe' : '/bin/sh';
};

export const getShellArgs = (command: string): string[] => {
  return isWindows() ? ['/C', command] : ['-c', command];
};

export const escapePathForShell = (path: string): string => {
  if (isWindows()) {
    // On Windows, wrap in quotes if the path contains spaces
    if (path.includes(' ')) {
      return `"${path}"`;
    }
    return path;
  }
  
  // On Unix-like systems, escape spaces and special characters
  return path.replace(/([\\' "])/g, '\\$1');
};
#!/usr/bin/env node

/**
 * Envdir CLI Entry Point
 * 
 * This is the main executable for the envdir command-line tool.
 * It uses ts-node for TypeScript execution during development
 * and compiled JavaScript in production.
 */

'use strict';

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// Get the directory where this script is located
const scriptDir = path.dirname(fs.realpathSync(__filename));
const projectRoot = path.resolve(scriptDir, '..');

// Check if we're running in development mode (source files exist)
// or in production mode (compiled files exist)
const isDevelopment = fs.existsSync(path.join(projectRoot, 'src', 'index.ts'));
const distPath = path.join(projectRoot, 'dist', 'index.js');

// Determine which entry point to use
const entryPoint = isDevelopment ? path.join(projectRoot, 'src', 'index.ts') : distPath;

// Get the node executable
const nodeBin = process.execPath;

// Arguments to pass to the script
const scriptArgs = process.argv.slice(2);

// Options for spawning the child process
const spawnOptions = {
  cwd: process.cwd(),
  env: process.env,
  stdio: 'inherit',
};

// Try to find ts-node or use node directly
async function run() {
  // Check if we should use ts-node
  if (isDevelopment) {
    const tsNodePath = path.join(projectRoot, 'node_modules', '.bin', 'ts-node');
    
    if (fs.existsSync(tsNodePath)) {
      // Use ts-node for TypeScript execution
      const args = [
        tsNodePath,
        '--project', path.join(projectRoot, 'tsconfig.json'),
        entryPoint,
        ...scriptArgs
      ];
      
      const child = spawn(nodeBin, args, spawnOptions);
      child.on('exit', (code) => process.exit(code || 0));
      child.on('error', (err) => {
        console.error('Failed to start:', err);
        process.exit(1);
      });
      return;
    }
  }
  
  // Fallback: Compile and run or use compiled version
  if (isDevelopment && !fs.existsSync(distPath)) {
    console.error('Error: Project not built. Run "npm run build" first.');
    console.error('Or install ts-node: npm install ts-node');
    process.exit(1);
  }
  
  // Use node with the compiled entry point
  const child = spawn(nodeBin, [entryPoint, ...scriptArgs], spawnOptions);
  child.on('exit', (code) => process.exit(code || 0));
  child.on('error', (err) => {
    console.error('Failed to start:', err);
    process.exit(1);
  });
}

run();

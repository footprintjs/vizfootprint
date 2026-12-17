// Check the installed declarations and their transitive imports, never a checkout.
export function compile(run, files, bundler = false, emit = false) {
  return run(process.execPath, [
    'node_modules/typescript/bin/tsc', '--strict', '--skipLibCheck', 'false', '--noEmit', String(!emit), '--target', 'es2022',
    '--module', bundler ? 'preserve' : 'NodeNext', '--moduleResolution', bundler ? 'bundler' : 'NodeNext',
    '--lib', 'es2022,dom,dom.iterable', '--pretty', 'false', '--jsx', 'react-jsx', ...files,
  ]);
}

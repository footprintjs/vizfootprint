import { build } from 'esbuild';
import { mkdtempSync, cpSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const dir=mkdtempSync(join(tmpdir(),'viz-join-doors-'));
try {
  await build({entryPoints:{'def/index':'src/def/index.ts','session/index':'src/session/index.ts'},outdir:join(dir,'dist'),
    bundle:true,format:'esm',splitting:true,packages:'external',platform:'node',target:'node22',logLevel:'error'});
  cpSync('package.json',join(dir,'package.json'));
  cpSync('test/dashboard-join',join(dir,'test'),{recursive:true});
  symlinkSync(resolve('node_modules'),join(dir,'node_modules'),'dir');
  for (const version of ['22.16.0','24.21.0']) {
    const node=join(homedir(),'.nvm/versions/node','v'+version,'bin/node');
    execFileSync(node,[join(dir,'test/cold.mjs')],{stdio:'inherit',timeout:45000});
  }
} finally {
  rmSync(dir,{recursive:true,force:true});
}

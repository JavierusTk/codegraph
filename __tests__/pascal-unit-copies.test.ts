/**
 * Several files may hold a unit of one name: a test double beside the tests, an
 * archived copy under the unit's own folder. A `uses` clause means one of them,
 * the nearest to the file that uses it, counted in folders walked up and down.
 * Shared leading folders alone put the double before the real unit for every
 * other test, and a call the double doesn't declare then linked nothing.
 *
 * And a data module's accessor, `dmMain`, reads like a lowercase name, which a
 * filter took for data: `if dmMain <> nil` and `dmMain.Table.Open` never
 * reached the function.
 */
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { CodeGraph } from '../src';

const unit = (name: string, intf: string, impl: string): string =>
  `unit ${name};\n\ninterface\n\n${intf}\nimplementation\n\n${impl}\nend.\n`;
const DB = unit('Db', 'function OpenQuery(const S: string): Integer; overload;\nfunction OpenQuery(N: Integer; const S: string): Integer; overload;\n',
  'function OpenQuery(const S: string): Integer;\nbegin\n  Result := 1;\nend;\n\nfunction OpenQuery(N: Integer; const S: string): Integer;\nbegin\n  Result := N;\nend;\n');
const FAKE = unit('Db', 'function Fake: Integer;\n', 'function Fake: Integer;\nbegin\n  Result := 0;\nend;\n');
const caller = (name: string): string =>
  unit(name, `procedure Run${name};\n`, `uses\n  Db;\n\nprocedure Run${name};\nvar\n  Q: Integer;\nbegin\n  Q := OpenQuery('x');\nend;\n`);

async function targets(files: Record<string, string>, from: string): Promise<string[]> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cg-pascal-copies-'));
  try {
    for (const [name, code] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), code);
    }
    const cg = await CodeGraph.init(dir, { index: true });
    try {
      const source = cg.getNodesByKind('function').find((n) => n.name === from);
      expect(source, from).toBeDefined();
      return cg.getOutgoingEdges(source!.id).filter((e) => e.kind === 'calls')
        .map((e) => cg.getNode(e.target)!).map((n) => `${n.name} ${n.filePath}`).sort();
    } finally {
      cg.close();
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

describe('Pascal units of one name', () => {
  it('reaches the real unit past a test double, from outside the tests and from another test', async () => {
    const files = {
      'App/Tests/work/fakes/Db.pas': FAKE,
      'App/Core/Db.pas': DB,
      'App/Tests/Suite/Case1.pas': caller('Case1'),
      'Other/Form1.pas': caller('Form1'),
    };
    expect(await targets(files, 'RunCase1')).toEqual(['OpenQuery App/Core/Db.pas']);
    expect(await targets(files, 'RunForm1')).toEqual(['OpenQuery App/Core/Db.pas']);
  });

  it('takes the copy beside the file that uses it', async () => {
    const files = { 'A/Db.pas': DB, 'B/Db.pas': DB, 'B/Form2.pas': caller('Form2') };
    expect(await targets(files, 'RunForm2')).toEqual(['OpenQuery B/Db.pas']);
  });

  it('takes the unit before an archived copy under its folder', async () => {
    const files = { 'Lib/_docs/old/Db.pas': DB, 'Lib/Db.pas': DB, 'Lib/ui/Form3.pas': caller('Form3') };
    expect(await targets(files, 'RunForm3')).toEqual(['OpenQuery Lib/Db.pas']);
  });
});

describe('Pascal data module accessors', () => {
  const MODULE = unit('MainModule', 'type\n  TdmMain = class\n    procedure Refresh;\n  end;\n\nfunction dmMain: TdmMain;\n',
    'procedure TdmMain.Refresh;\nbegin\nend;\n\nfunction dmMain: TdmMain;\nbegin\n  Result := nil;\nend;\n');

  it('links the accessor read on its own and as a receiver, and no enum value of the same shape', async () => {
    const files = {
      'MainModule.pas': MODULE,
      'Use.pas': unit('Use', 'procedure RunUse;\n',
        'uses\n  MainModule, Graphics;\n\nprocedure RunUse;\nvar\n  C: Integer;\nbegin\n  if dmMain <> nil then\n    dmMain.Refresh;\n  C := clRed;\nend;\n'),
    };
    expect(await targets(files, 'RunUse')).toEqual(expect.arrayContaining(['dmMain MainModule.pas', 'Refresh MainModule.pas']));
    expect((await targets(files, 'RunUse')).filter((t) => /clRed/.test(t))).toEqual([]);
  });
});

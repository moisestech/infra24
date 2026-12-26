import { readFileSync, writeFileSync } from 'node:fs';

function parsePlan(raw) {
  const begin="BEGIN CURRICULUM RECORDS v1",end="END CURRICULUM RECORDS v1";
  if(raw.split(begin).length!==2||raw.split(end).length!==2||raw.indexOf(begin)>=raw.indexOf(end))throw Error("Invalid record boundaries");
  const keys={"Title":"title","Objective":"objective","Question":"question","Research leads":null,"Class A":"classA","Class B":"classB","Assignment":"assignment","Evidence":"evidence","Alternative":"alternative"};
  const result=[];let current=null,seen=new Set();
  const flush=()=>{if(!current)return;if(seen.size!==Object.keys(keys).length)throw Error("Missing fields for "+current.slug);result.push(current)};
  for(const rawLine of raw.slice(raw.indexOf(begin)+begin.length,raw.indexOf(end)).split(/\r?\n/)){
    const line=rawLine.trim();if(!line)continue;
    const week=/^WEEK (\d{2})$/.exec(line);
    if(week){flush();const n=Number(week[1]);if(n!==result.length+1||n>19)throw Error("Unexpected week "+n);current={week:n,slug:"week-"+week[1]};seen=new Set();continue}
    const colon=line.indexOf(": ");const label=line.slice(0,colon),value=line.slice(colon+2);
    if(!current||colon<0||!Object.prototype.hasOwnProperty.call(keys,label)||seen.has(label)||!value)throw Error("Unexpected record line: "+label);
    seen.add(label);
    if(keys[label]!==null){if(/https?:\/\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(value))throw Error("Unexpected link or email in public field");current[keys[label]]=value}
  }
  flush();if(result.length!==19)throw Error("Expected 19 weeks");return result;
}

const generated = (data)=>"// Generated from the explicitly reviewed public-field selection of the Drive studio plan. Do not edit manually.\n// Draft scaffold; does not imply school, source or publication approval.\nexport const digitalArtStudioPlan = "+JSON.stringify(data,null,2)+" as const\n";

// Usage: node scripts/tools/import-dcc-digital-art-plan.mjs <private-text-export> [output-path]
// Without output path, emits candidate content to stdout. Never fetches Drive or commits automatically.
const [input,output] = process.argv.slice(2);
if (!input) throw Error('Provide a local plain-text export of the designated curriculum document');
const data = parsePlan(readFileSync(input, 'utf8'));
const source = generated(data);
if (output) writeFileSync(output, source, 'utf8'); else process.stdout.write(source);

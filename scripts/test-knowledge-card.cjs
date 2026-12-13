const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const modules = new Map(), canvases = [];
let failEncoding = false, deferEncoding = false;
const encodings = [];
function canvas() {
    const drawn = [];
    const ctx = { font:'', scale(){}, save(){}, restore(){}, translate(){}, fillRect(){}, strokeRect(){}, createLinearGradient(){return {addColorStop(){}};},
        measureText(text){ return {width:Array.from(text).length*14}; }, fillText(text,x,y){drawn.push({text,x,y,font:this.font});} };
    const value = {width:0,height:0,drawn,getContext:()=>ctx,toBlob(callback){
        const finish=()=>callback(failEncoding?null:new Blob(['png'],{type:'image/png'}));
        if(deferEncoding)encodings.push(finish);else finish();
    }};
    canvases.push(value);return value;
}
const doc = {adoptNode:value=>value};
function load(file) {
    file=path.resolve(file);if(modules.has(file))return modules.get(file);
    const exports={};modules.set(file,exports);
    const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
    vm.runInNewContext(code,{exports,console,Intl,Blob,createEl:tag=>{assert.equal(tag,'canvas');return canvas();},require:name=>{
        if(name==='obsidian')return {moment:{locale:()=> 'en'}};
        const target=path.resolve(path.dirname(file),name);return load(fs.existsSync(target+'.ts')?target+'.ts':path.join(target,'index.ts'));
    }},{filename:file});return exports;
}
const {normalizeCardPreferences,CARD_THEMES}=load('src/features/knowledge-card/preferences.ts');
const {createCardDraft,cardContent}=load('src/features/knowledge-card/model.ts');
const {wrapCardText,cleanCardText,balanceCardText}=load('src/features/knowledge-card/text.ts');
const {renderKnowledgeCard}=load('src/features/knowledge-card/render.ts');
const prefs=normalizeCardPreferences();
const content={quote:'Learn by connecting ideas.',notes:['Explain it in your own words.','Try it in a real situation.'],source:'Reading notes',date:'2026-12-07',notesLabel:'My thoughts',quoteLabel:'Highlight'};
async function main() {
    const normalized=normalizeCardPreferences({theme:'bad',format:'bad',fontSize:'bad',showSource:false,showDate:true,quote:'private',source:'private'});
    assert.equal(normalized.theme,'paper');assert.equal(normalized.format,'auto');assert.equal(normalized.fontSize,'medium');
    assert.equal(normalized.showSource,false);assert.equal(normalized.showDate,true);
    assert.equal(Object.keys(normalized).sort().join(','),'backdrop,fontSize,format,layout,showDate,showSource,theme');
    const source={text:'Original quote',filePath:'private/folder/note.md',comments:[{id:'c',content:'Original note',createdAt:1,updatedAt:1}]};
    const serialized=JSON.stringify(source),draft=createCardDraft(source);
    assert.equal(draft.source,'note');draft.quote='Edited';draft.notes[0].text='Changed';draft.source='Public title';
    assert.equal(JSON.stringify(source),serialized,'Export edits must not mutate the live highlight or comments');
    assert.equal(cardContent(draft,'quote','','Notes').notes.length,0);
    assert.equal(cardContent(draft,'notes','','Notes').quote,'');draft.notes[0].selected=false;
    assert.equal(cardContent(draft,'both','','Notes').notes.length,0);
    assert.equal(createCardDraft({...source,kind:'file-comment'}).quote,'','File comments must not export the placeholder as a quote');
    assert.equal(cleanCardText(' \u0000hello\r\nworld\t '),'hello\nworld');
    assert.equal(wrapCardText('hello world',6,t=>t.length).join('|'),'hello|world');
    const chinese='建立联系才能形成知识';assert.equal(wrapCardText(chinese,3,t=>Array.from(t).length).join(''),chinese);
    const emoji='👨‍👩‍👧‍👦';assert.equal(wrapCardText(emoji+emoji,1,t=>Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(t)).length).join('|'),emoji+'|'+emoji);
    assert.equal(wrapCardText('first\n\nlast',40,t=>t.length).join('|'),'first||last');
    for(const value of ['知识需要建立联系。','看看（有用的联系）是什么。','「让想法连接知识」，然后实践。']) {
        const wrapped=wrapCardText(value,5,t=>Array.from(t).length);
        assert.equal(wrapped.join(''),value);
        assert.ok(wrapped.every(line=>!(/^[，。！？）》」』]/.test(line))&&!(/[（《「『]$/.test(line))),'CJK punctuation stays with its text');
    }
    const balanced=balanceCardText('形成联系才能让知识真正变得有用。',15,t=>Array.from(t).length);
    assert.equal(balanced.join(''),'形成联系才能让知识真正变得有用。');
    assert.ok(balanced[balanced.length-1].length>4,'Display quotes must not end with a punctuation-only line');
    for(const theme of CARD_THEMES) {
        const image=await renderKnowledgeCard(doc,content,{...prefs,theme});
        assert.equal(image.width,1280);assert.ok(image.height>=640);assert.equal(image.blob.type,'image/png');
        const text=image.canvas.drawn.map(row=>row.text).join(' ');
        for(const item of [content.quote,...content.notes,content.source])assert.ok(text.includes(item));
        assert.ok(!text.includes(content.date),'Export date is private by default');
    }
    const {composeCard}=load('src/features/knowledge-card/layout.ts');
    const {CARD_LAYOUTS}=load('src/features/knowledge-card/preferences.ts');
    const measure={font:'',measureText:value=>({width:Array.from(value).length*14})};
    const positions=[];
    for(const layout of CARD_LAYOUTS) {
        const plan=composeCard(measure,content,{...prefs,layout});
        positions.push(JSON.stringify(plan.text.map(block=>[block.x,block.y,block.width,block.centered])));
        for(const block of plan.text) {
            assert.ok(block.x>=0 && block.x+block.width<=640,'Text stays within horizontal bounds');
            assert.ok(block.y+block.lines.length*block.lineHeight<plan.height,'Measured height reserves the full body');
        }
        if(layout==='excerpt')assert.ok(plan.rules.some(rule=>rule.ink==='surface'&&rule.radius===16)&&plan.rules.some(rule=>rule.ink==='accent'&&rule.radius===11),'Modern card uses tinted icon chip and inset bento surface');
        if(layout==='letterpress')assert.ok(plan.text.some(block=>block.lines.includes('❖'))&&plan.frameBottom>0&&plan.footerAlign==='left','Letterpress uses outer frame above left-aligned badge footer');
        if(layout==='notebook')assert.ok(plan.rules.some(rule=>rule.width===1)&&plan.rules.some(rule=>rule.height===.6),'Notebook uses a margin and measured baselines');
        for(const mode of ['both','quote','notes']) {
            const input={...content,quote:mode==='notes'?'':content.quote,notes:mode==='quote'?[]:content.notes};
            const image=await renderKnowledgeCard(doc,input,{...prefs,layout});
            const drawn=image.canvas.drawn.map(row=>row.text).join(' ');
            if(input.quote)assert.ok(drawn.includes(input.quote));
            for(const note of input.notes)assert.ok(drawn.includes(note),'Every selected thought survives each composition');
        }
        await assert.rejects(renderKnowledgeCard(doc,{...content,quote:'word '.repeat(400)},{...prefs,layout,format:'square'}),error=>error.reason==='fit');
    }
    assert.equal(new Set(positions).size,4,'Layouts must change geometry, not only colors');
    assert.equal(normalizeCardPreferences({layout:'invalid'}).layout,'editorial');
    assert.equal(normalizeCardPreferences({layout:'split'}).layout,'editorial');
    assert.equal(normalizeCardPreferences({layout:'excerpt'}).layout,'excerpt');
    assert.equal(normalizeCardPreferences({layout:'letterpress'}).layout,'letterpress');
    assert.equal(normalizeCardPreferences({layout:'notebook'}).layout,'notebook');
    assert.equal(normalizeCardPreferences({backdrop:'linen'}).backdrop,'linen');
    assert.equal(normalizeCardPreferences({backdrop:'mist'}).backdrop,'mist');
    assert.equal(normalizeCardPreferences({backdrop:'aurora'}).backdrop,'aurora');
    assert.equal(normalizeCardPreferences({backdrop:'invalid'}).backdrop,'none');
    const framed=await renderKnowledgeCard(doc,content,{...prefs,backdrop:'aurora'});
    assert.equal(framed.width,1424,'Gradient backdrop adds symmetric 36px logical frame at 2x');
    const mdCard=await renderKnowledgeCard(doc,{...content,quote:'**它是一个动态的系统**。**它的力量不是来自于深层次的 "知识 "储备**',notes:['- **加粗** *斜体* `code` ==高亮== ~~删除~~ [[Note|别名]] [链接](https://example.com)']},prefs);
    const mdText=mdCard.canvas.drawn.map(row=>row.text).join('');
    assert.ok(!mdText.includes('**')&&!mdText.includes('[[')&&!mdText.includes('https://'),'Markdown markers are rendered instead of drawn raw');
    assert.ok(mdText.includes('它是一个动态的系统')&&mdText.includes('别名')&&mdText.includes('链接')&&mdText.includes('• '),'Markdown display text and bullets survive rendering');
    assert.ok(mdCard.canvas.drawn.some(row=>row.text.includes('它是一个动态的系统')&&row.font.startsWith('700 ')),'Bold markdown renders with 700 font weight');
    const excerptNotesOnly=composeCard(measure,{...content,quote:''},{...prefs,layout:'excerpt',showSource:false,showDate:false});
    assert.ok(excerptNotesOnly.rules.some(rule=>rule.ink==='surface'&&rule.radius===16)&&!excerptNotesOnly.rules.some(rule=>rule.radius===11),'Modern card omits header when source and date are hidden while keeping inset bento notes panel');
    const square=await renderKnowledgeCard(doc,content,{...prefs,format:'square'});assert.equal(square.height,1280);
    const portrait=await renderKnowledgeCard(doc,content,{...prefs,format:'portrait'});assert.equal(portrait.height,1708);
    const hidden=await renderKnowledgeCard(doc,content,{...prefs,showSource:false,showDate:true});
    assert.ok(!hidden.canvas.drawn.some(row=>row.text.includes(content.source)));assert.ok(hidden.canvas.drawn.some(row=>row.text.includes(content.date)));
    const notes=await renderKnowledgeCard(doc,{...content,quote:''},prefs);assert.ok(notes.canvas.drawn.some(row=>row.text.includes(content.notes[0])));
    await assert.rejects(renderKnowledgeCard(doc,{...content,quote:'',notes:[]},prefs),error=>error.reason==='empty');
    await assert.rejects(renderKnowledgeCard(doc,{...content,quote:'word '.repeat(400)}, {...prefs,format:'square'}),error=>error.reason==='fit');
    await assert.rejects(renderKnowledgeCard(doc,{...content,quote:'x'.repeat(17000)},prefs),error=>error.reason==='long');
    await assert.rejects(renderKnowledgeCard(doc,{...content,quote:'line\n'.repeat(150)},prefs),error=>error.reason==='long');
    assert.equal(canvases[canvases.length-1].width,0,'Oversized layouts release their canvas');
    failEncoding=true;await assert.rejects(renderKnowledgeCard(doc,content,prefs),error=>error.reason==='canvas');
    assert.equal(canvases[canvases.length-1].width,0,'Encoding errors release their canvas');failEncoding=false;
    deferEncoding=true;let complete=false;const pending=renderKnowledgeCard(doc,content,prefs).then(value=>{complete=true;return value;});
    await Promise.resolve();assert.equal(complete,false);encodings.shift()();await pending;
    const {normalizeSettings}=load('src/settings/SettingsMigration.ts');
    const settings=normalizeSettings({knowledgeCard:{theme:'sage',source:'private',quote:'private'},export:{exportPath:'exports'}});
    assert.equal(settings.knowledgeCard.theme,'sage');assert.equal(settings.export.exportPath,'exports');
    assert.equal(settings.knowledgeCard.source,undefined);assert.equal(settings.knowledgeCard.quote,undefined);
    console.log('Knowledge cards passed: detached drafts, appearance-only settings, content modes, Unicode wrapping, six themes, sizes, source/date privacy, capacity and encoding failures.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});

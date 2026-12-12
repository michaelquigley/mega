// From the root, node probes/type-glyphs.mjs. Draw the type study with
// mega's three shipped glyphs and two proposed ones. Needs the UI packages,
// both house faces installed and FFmpeg with librsvg. No service or browser.
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const material = name => readFileSync('ui/node_modules/@material-design-icons/svg/filled/' + name + '.svg', 'utf8')
  .replace(/<svg[^>]*>|<\/svg>/g, '')

const monster = [
  '............#####...',
  '...........#######..',
  '........#.###.#####.',
  '........###########.',
  '......#.######......',
  '......###########...',
  '.......######.......',
  '....##########..##..',
  '.....###########....',
  '......#########.....',
  '...##########.......',
  '#...##########......',
  '#...##########......',
  '##..##########......',
  '.#############......',
  '..#######..###......',
  '....####...####.....',
  '.....####..#####....',
]
function godzilla() {
  return '<g shape-rendering="crispEdges">' + monster.map((line,y) =>
    Array.from(line.matchAll(/#+/g), run =>
      '<rect x="'+(run.index+2)+'" y="'+(y+3)+'" width="'+run[0].length+'" height="1"/>'
    ).join('')
  ).join('') + '</g>'
}

function brain(bg) {
  const hemisphere = '<circle cx="8.6" cy="5" r="2.6"/><circle cx="6.7" cy="9" r="4.5"/>'+
    '<circle cx="5.8" cy="13.2" r="4.5"/><circle cx="7.7" cy="17.4" r="3.5"/>'+
    '<rect x="6" y="5" width="5.2" height="12"/>'+
    '<g fill="'+bg+'"><rect x="3" y="8.6" width="4.7" height="1.55" rx=".77" transform="rotate(-30 3 9)"/>'+
    '<rect x="7.3" y="12" width="6" height="1.55" rx=".77" transform="rotate(26 7.3 12)"/>'+
    '<rect x="2.3" y="16.2" width="4" height="1.5" rx=".75" transform="rotate(-25 2.3 16)"/></g>'
  return hemisphere + '<g transform="translate(24 0) scale(-1 1)">'+hemisphere+'</g>'
}

const width=544, height=330
const light=['#efeee9','#24231f','#42413c','#615f58','#bdbbb4','#0f6d30']
const dark=['#232427','#e6e4de','#c0beb6','#9b998f','#515255','#46d97a']
function panel(x,[bg,ink,icon,muted,guide,green]) {
  let s = '<g transform="translate('+x+' 0)"><rect width="272" height="'+height+'" fill="'+bg+'"/>'
  const text=(x,y,t,size=15,color=ink,face='Source Serif 4',weight=400) => {
    s+='<text x="'+x+'" y="'+y+'" font-family="'+face+'" font-weight="'+weight+'" font-size="'+size+'" fill="'+color+'">'+t+'</text>'
  }
  const glyph=(x,y,mark,size=14)=>{
    s+='<g fill="'+icon+'" transform="translate('+x+' '+y+') scale('+(size/24)+')">'+mark+'</g>'
  }
  const dot=(x,y,color)=>{s+='<circle cx="'+x+'" cy="'+y+'" r="3" fill="'+color+'"/>'}
  const mono=(x,y,t)=>text(x,y,t,12,ink,'Nordwand Mono')
  const bar=(x,y,w,h)=>{s+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+guide+'"/>'}
  const row=(y,mark,t,live)=>{
    dot(60,y,live?green:muted)
    glyph(72,y-7,mark)
    text(92,y+5,t)
  }
  glyph(10,13,material('expand_more'),18)
  dot(37,22,green)
  text(48,27,'relay',16,ink,'Source Serif 4',600)
  mono(45,50,'sync')
  bar(49,58,1,70)
  row(69,brain(bg),'Retry policy',true)
  row(93,material('build'),'Resume uploads')
  row(117,godzilla(),'End-to-end pass',true)
  mono(45,151,'storage')
  bar(49,159,1,70)
  row(170,material('lightbulb'),'Cache limits')
  row(194,material('format_list_bulleted'),'Eviction tests')
  row(218,brain(bg),'Retry policy',true)
  bar(16,243,240,1)
  glyph(48,257,brain(bg),42)
  glyph(179,257,godzilla(),42)
  mono(51,316,'Brain')
  mono(171,316,'Godzilla')
  return s+'</g>'
}
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+(width*3)+'" height="'+(height*3)+'" viewBox="0 0 '+width+' '+height+'">'+panel(0,light)+panel(272,dark)+'</svg>'
writeFileSync('work/mega-type-glyphs.svg',svg)
execFileSync('ffmpeg',['-nostdin','-v','error','-y','-i','work/mega-type-glyphs.svg','-frames:v','1','work/mega-type-glyphs.png'],{stdio:'inherit'})
const png=readFileSync('work/mega-type-glyphs.png')
const alt='Guide in light and dark. Retry policy has the brain for design and planning. End-to-end pass has Godzilla for all three types. Both symbols appear three times larger below.'
writeFileSync('work/mega-type-glyphs.html','<div id="mega-type-glyphs"><img width="'+width+'" height="'+height+'" style="max-width:100%;height:auto;display:block" alt="'+alt+'" src="data:image/png;base64,'+png.toString('base64')+'"></div>\n')

import fs from 'fs';
const s=JSON.parse(fs.readFileSync('strings.json'));
const bad=k=> /^eyJ|^[#.:\[]|^\d+ \d+px|px |^\w+\/|\.json$|\.js$|\.mp3|^[a-z-]+="|=\"|^[a-z]+:\s|^(Escape|Enter|ArrowLeft|ArrowRight|Space)$|^width=|system-ui|^[a-z_]+\(|=>|&&|\|\||^\{\}$|^data-|^[A-Z][a-z]+-[A-Z]/.test(k) || !/[a-zà-ÿ]{2}/i.test(k.replace(/\{\}/g,''));
const keep=Object.keys(s).filter(k=>!bad(k));
fs.writeFileSync('keys.json',JSON.stringify(keep));
console.log(keep.length, keep.reduce((a,b)=>a+b.length,0));
// regroupe par fichier principal pour traduire avec le contexte
const order=['index.html','main.js','config.js','store.js','dom.js','time.js','path.js','rewards.js','srs.js','awake.js','call.js','mushaf.js','drill.js','home.js','auth.js','student.js','parent.js','teacher.js','teachers.js','teacher-profile.js','account.js','admin.js','course.js','lesson.js','practice.js','progress.js','kids.js','games.js','listen.js','recite.js','live.js','classroom.js','help.js','surahs.js','lessons.js','akhdari.js'];
keep.sort((a,b)=>Math.min(...s[a].map(f=>order.indexOf(f)))-Math.min(...s[b].map(f=>order.indexOf(f))));
fs.writeFileSync('keys.json',JSON.stringify(keep));

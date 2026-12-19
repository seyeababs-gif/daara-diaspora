// Connexion et inscription (familles et enseignants).
import { $, esc, toast } from '../lib/dom.js';
import { TIMEZONES, guessTz } from '../lib/time.js';
import { HOME } from '../main.js';
import { GOALS, setDemo } from '../config.js';

export default async function auth(el, ctx, params, name) {
  let mode = name === 'inscription' ? 'up' : 'in';
  let role = params[0] === 'enseignant' ? 'teacher' : params[0] === 'adulte' || !ctx.CONFIG.KIDS ? 'student' : 'parent';
  const demo = ctx.api.mode === 'demo';

  const after = async () => {
    await ctx.refreshMe();
    const next = sessionStorage.getItem('daara.after'); sessionStorage.removeItem('daara.after');
    if (next && next !== location.hash) location.hash = next; else ctx.go(HOME[ctx.me.role]);
  };

  // Phase de conception : uniquement le choix de l'espace, sans formulaire.
  if (ctx.CONFIG.DESIGN_MODE) {
    el.innerHTML = `<div class="auth" style="margin-top:12px;max-width:620px">
      <img class="brand-logo" src="assets/alkabirou-logo.webp" alt="Alkabirou : apprendre, réciter, mémoriser. Le Coran, à la portée de tous." width="480" height="480">
      <h2 style="text-align:center">Choisissez votre espace</h2>
      <p class="mut" style="text-align:center">Accès libre pendant la conception, sans mot de passe. Les données sont des exemples, gardées dans ce navigateur.</p>
      <div class="role-pick">
        ${ctx.CONFIG.KIDS ? '<button data-demo="parent"><b>Parent</b><span>Je fais apprendre le Coran à mes enfants</span><small>Exemple : Fatou, à Paris, avec Aïcha et Moussa</small></button>' : ''}
        <button data-demo="student"><b>Élève</b><span>J'apprends et j'écoute : seul ou avec un enseignant</span><small>Exemple : Khadija, à Montréal</small></button>
        <button data-demo="teacher"><b>Enseignant</b><span>J'enseigne le Coran, d'où que je sois</span><small>Exemple : Oustaz Ibrahima, à Dakar</small></button>
      </div>
      <p class="small mut" style="text-align:center;margin-top:14px"><button class="btn ghost sm" data-demo="admin">Espace équipe Alkabirou</button></p></div>`;
    el.addEventListener('click', async e => {
      const d = e.target.closest('[data-demo]'); if (!d) return;
      await ctx.api.demoAs(d.dataset.demo); after();
    });
    return;
  }

  const why = sessionStorage.getItem('daara.after');
  const draw = () => {
    el.innerHTML = `<div class="auth" style="margin-top:12px">
      <div class="auth-head"><img src="assets/alkabirou-mark.png" alt="" width="56" height="56"><h2>${mode === 'up' ? 'Rejoindre Alkabirou' : mode === 'forgot' ? 'Mot de passe oublié' : 'Bon retour'}</h2>
        <p class="mut small">${mode === 'forgot' ? 'Indiquez votre e-mail : nous vous envoyons un lien pour choisir un nouveau mot de passe.' : mode === 'up' ? 'Gratuit, en une minute.' : why ? 'Connectez-vous pour continuer : vos leçons et vos progrès sont gardés dans votre compte.' : 'Retrouvez vos cours et vos progrès.'}</p></div>
      ${demo ? `<div class="card" style="margin-bottom:16px">
        <h3>Essayer sans compte</h3><p class="mut small">Découvrez chaque espace avec des données d'exemple.</p>
        <div class="demo-roles">
          ${ctx.CONFIG.KIDS ? '<button data-demo="parent">Parent<small>Fatou, à Paris</small></button>' : ''}
          <button data-demo="student">Élève<small>Khadija, à Montréal</small></button>
          <button data-demo="teacher">Enseignant<small>Oustaz Ibrahima</small></button>
          <button data-demo="admin">Administrateur<small>Équipe Alkabirou</small></button>
        </div></div>` : ''}
      <div class="card">
        ${mode === 'forgot' ? '' : `<div class="seg" role="tablist" style="margin-bottom:14px">
          <button role="tab" class="${mode === 'in' ? 'on' : ''}" data-mode="in">Se connecter</button>
          <button role="tab" class="${mode === 'up' ? 'on' : ''}" data-mode="up">Créer un compte</button>
        </div>`}
        ${!demo && ctx.api.googleOn && mode !== 'forgot' && (mode === 'in' || role !== 'teacher') ? `<button type="button" class="btn ghost block g-btn" id="google"><svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> ${mode === 'in' ? 'Se connecter avec Google' : 'Continuer avec Google'}</button>
        <div class="or-line"><span>ou avec votre e-mail</span></div>` : ''}
        <form id="f" novalidate>
          ${mode === 'up' ? `
            <label class="f">Je suis</label>
            <div class="seg">${ctx.CONFIG.KIDS ? `<button type="button" class="${role === 'parent' ? 'on' : ''}" data-role="parent">Un parent</button>` : ''}<button type="button" class="${role === 'student' ? 'on' : ''}" data-role="student">${ctx.CONFIG.KIDS ? 'Un adulte qui apprend' : 'Un élève'}</button><button type="button" class="${role === 'teacher' ? 'on' : ''}" data-role="teacher">Un enseignant</button></div>
            <label class="f" for="fn">Nom complet</label><input id="fn" autocomplete="name" required>
            ${role === 'student' ? `<label class="f" for="goal">Mon objectif</label><select id="goal">${GOALS.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select>` : ''}
            <label class="f" for="tz">${role === 'teacher' ? 'Fuseau horaire' : 'Vous habitez'}</label>
            <select id="tz">${TIMEZONES.map(([z, l]) => `<option value="${z}" ${z === (role === 'teacher' ? 'Africa/Dakar' : guessTz()) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>` : ''}
          <label class="f" for="em">E-mail</label><input id="em" type="email" autocomplete="email" required ${demo && mode === 'in' ? 'placeholder="parent@demo.sn"' : ''}>
          ${mode === 'forgot' ? '' : `<label class="f" for="pw">Mot de passe</label><input id="pw" type="password" autocomplete="${mode === 'up' ? 'new-password' : 'current-password'}" minlength="8" required>`}
          ${mode === 'up' && role === 'teacher' ? '<p class="notice" style="margin-top:12px">Votre profil sera visible des élèves après un court entretien et la vérification de votre identité par notre équipe.</p>' : ''}
          <p class="small" id="err" style="color:var(--red);min-height:20px;margin:10px 0 0"></p>
          <button class="btn block" type="submit">${mode === 'forgot' ? 'Recevoir le lien' : mode === 'in' ? 'Se connecter' : 'Créer mon compte'}</button>
        </form>
        ${!demo && mode === 'in' ? '<p class="small" style="text-align:center;margin:12px 0 0"><button type="button" class="btn ghost sm" id="forgot">Mot de passe oublié ?</button></p>' : ''}
        ${mode === 'forgot' ? '<p class="small" style="text-align:center;margin:12px 0 0"><button type="button" class="btn ghost sm" data-mode="in">← Retour à la connexion</button></p>' : ''}
      </div>

      </div>`;
  };
  draw();

  el.addEventListener('click', async e => {
    if (e.target.closest('#try-demo')) return setDemo(true);
    if (e.target.closest('#google')) {
      const g = e.target.closest('#google'); g.disabled = true;
      try { await ctx.api.signInWithGoogle(); } catch (x) { $('#err').textContent = x.message; g.disabled = false; }
      return;
    }
    if (e.target.closest('#forgot')) { const em = $('#em')?.value; mode = 'forgot'; draw(); if (em) $('#em').value = em; $('#em').focus(); return; }
    const d = e.target.closest('[data-demo]');
    if (d) { await ctx.api.demoAs(d.dataset.demo); toast('Bienvenue dans la démonstration.', 'good'); return after(); }
    const m = e.target.closest('[data-mode]'); if (m) { mode = m.dataset.mode; draw(); return; }
    const r = e.target.closest('[data-role]'); if (r) { role = r.dataset.role; const keep = { fn: $('#fn')?.value, em: $('#em')?.value }; draw(); if (keep.fn) $('#fn').value = keep.fn; if (keep.em) $('#em').value = keep.em; }
  });
  el.addEventListener('submit', async e => {
    e.preventDefault();
    const err = $('#err'), btn = e.target.querySelector('[type=submit]');
    const email = $('#em').value.trim(), password = $('#pw')?.value || '';
    if (!/^\S+@\S+\.\S+$/.test(email)) return (err.textContent = 'Adresse e-mail invalide.');
    if (mode === 'forgot') {
      btn.disabled = true; err.textContent = '';
      try {
        await ctx.api.resetPassword(email);
        el.querySelector('.auth').innerHTML = `<div class="card" style="text-align:center"><h3>Vérifiez votre boîte mail</h3><p class="mut">Si un compte existe pour ${esc(email)}, vous allez recevoir un lien pour choisir un nouveau mot de passe. Pensez à regarder dans les courriers indésirables.</p><button class="btn ghost" data-mode="in">Retour à la connexion</button></div>`;
      } catch (x) { err.textContent = x.message; btn.disabled = false; }
      return;
    }
    if (!demo && password.length < 8) return (err.textContent = 'Le mot de passe doit faire au moins 8 caractères.');
    btn.disabled = true; err.textContent = '';
    try {
      if (mode === 'in') { await ctx.api.signIn(email, password); return after(); }
      const full_name = $('#fn').value.trim();
      if (full_name.length < 2) throw new Error('Indiquez votre nom.');
      const r = await ctx.api.signUp({ email, password, full_name, role, timezone: $('#tz').value, goal: $('#goal')?.value });
      if (r.needsConfirmation) { el.innerHTML = `<div class="auth card" style="margin-top:12px;text-align:center"><h3>Vérifiez votre boîte mail</h3><p class="mut">Nous avons envoyé un lien de confirmation à ${esc(email)}.</p></div>`; return; }
      toast('Compte créé. Bienvenue !', 'good'); after();
    } catch (x) { err.textContent = x.message; btn.disabled = false; }
  });
}

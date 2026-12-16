// EXCLUIR CONTA PELO SITE (sem o app), para contas ligadas ao Google.
// A pessoa entra com o Google, confere o nome de jogador e apaga a conta na hora.
// Usa a mesma função do botão do app (excluir_minha_conta, em supabase/excluir-conta.sql).
//
// Endereço do servidor e chave PÚBLICA (copiados do .env: VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY).
// Esses dois podem ficar públicos (o app já leva os dois dentro dele).
// NUNCA cole aqui a chave secreta (a que começa com "sb_secret_" ou a "service_role").
const SUPABASE_URL = 'https://hqsmqgilifpvwzsnpsko.supabase.co';
const CHAVE_PUBLICA = 'sb_publishable_FsGjZB1cossg4ysdhYAipA_ByHX_10x';

const caixa = document.getElementById('excluir-site');
const status = caixa.querySelector('.ex-status');
const acoes = caixa.querySelector('.ex-acoes');

/** Mostra uma mensagem e os botões pedidos. */
function mostrar(texto, botoes = []) {
  status.innerHTML = texto;
  acoes.innerHTML = '';
  for (const b of botoes) {
    if (b.html) {
      acoes.insertAdjacentHTML('beforeend', b.html);
      continue;
    }
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = b.texto;
    if (b.classe) el.className = b.classe;
    el.addEventListener('click', b.acao);
    acoes.appendChild(el);
  }
}

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function iniciar() {
  if (SUPABASE_URL.startsWith('COLE_') || CHAVE_PUBLICA.startsWith('COLE_')) {
    mostrar('Esta opção ainda não está disponível. Use o app ou peça por e-mail (veja abaixo).');
    return;
  }
  let supabase;
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    supabase = createClient(SUPABASE_URL, CHAVE_PUBLICA, {
      auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, storageKey: 'enigmaticus-excluir-conta' },
    });
  } catch {
    mostrar('Não consegui carregar esta opção agora. Tente de novo mais tarde ou peça por e-mail (veja abaixo).');
    return;
  }

  const sair = async () => {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    history.replaceState(null, '', location.pathname);
  };
  const entrar = () =>
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
    });
  const telaEntrar = (aviso = '') =>
    mostrar(`${aviso}Entre com a conta Google que está ligada ao jogo.`, [
      { texto: 'Entrar com o Google', classe: 'ex-google', acao: entrar },
    ]);

  // voltando do Google, a sessão chega pelo endereço (o "code" do login)
  const { data } = await supabase.auth.getSession();
  history.replaceState(null, '', location.pathname); // limpa o "?code=..." do endereço
  const usuario = data.session?.user;
  if (!usuario) return telaEntrar();

  // Entrar com um Google que NÃO tinha conta no jogo cria uma conta nova (vazia) na hora.
  // Nesse caso apagamos essa conta vazia e avisamos que não havia conta ligada a este Google.
  const novo = Date.now() - new Date(usuario.created_at).getTime() < 5 * 60 * 1000;
  if (novo) {
    try {
      await supabase.rpc('excluir_minha_conta');
    } catch {
      /* sem internet: a conta vazia fica, sem problema */
    }
    await sair();
    return telaEntrar(
      `Não encontramos nenhuma conta do jogo ligada a <b>${esc(usuario.email ?? 'este Google')}</b>. Nada foi apagado.<br>`,
    );
  }

  const { data: jogador } = await supabase.from('jogadores').select('nome').eq('id', usuario.id).maybeSingle();
  const nome = jogador?.nome ? `<b>${esc(jogador.nome)}</b>` : 'sem nome';
  mostrar(
    `Conta encontrada: jogador ${nome} (Google <b>${esc(usuario.email ?? '')}</b>).<br>Excluir apaga a conta e todo o progresso para sempre.`,
    [
      { html: '<label class="ex-confirma"><input type="checkbox" class="ex-certeza"> Entendo que isso não pode ser desfeito.</label>' },
      {
        texto: 'Excluir minha conta',
        classe: 'ex-perigo',
        acao: async (e) => {
          const botao = e.currentTarget;
          if (!caixa.querySelector('.ex-certeza')?.checked) {
            if (!status.querySelector('.ex-aviso')) status.insertAdjacentHTML('beforeend', '<br><b class="ex-aviso">Marque a caixinha para confirmar.</b>');
            return;
          }
          botao.disabled = true;
          const { error } = await supabase.rpc('excluir_minha_conta');
          if (error) {
            botao.disabled = false;
            if (!status.querySelector('.ex-erro')) status.insertAdjacentHTML('beforeend', '<br><b class="ex-erro">Não deu certo agora. Tente de novo em instantes.</b>');
            return;
          }
          await sair();
          mostrar('<b>Pronto! Sua conta foi excluída.</b> Se o app ainda estiver no celular, ele vai começar uma conta nova de convidado.');
        },
      },
      {
        texto: 'Sair sem excluir',
        acao: async () => {
          await sair();
          telaEntrar();
        },
      },
    ],
  );
}

void iniciar();

// Cola da auditoria. Texto da gestão do SGSI; "refs" aponta para cartões (data/cards) que
// trazem o documento, a seção, a página e o trecho da política que embasa cada resposta.
// "nota" marca o que é prática interna e não está escrito assim nas políticas.
window.COLA = {
  title: 'Cola da auditoria',
  intro: 'O auditor externo (Fernando) vem de 21 a 24/12 e de 28 a 30/12. Ele pode chamar qualquer pessoa pra uma conversa rápida, de uns 10 minutos. Ninguém precisa decorar política. Ele quer ver se a gente sabe o básico e faz no dia a dia.',
  how: [
    'Fala o que você faz de verdade, do jeito que faz',
    'Se não souber, diz “não sei, mas sei onde procurar” ou “pergunto pro Nader”. Isso é ok',
    'Não inventa e não chuta. Resposta inventada pesa mais do que um “não sei”',
  ],
  items: [
    {
      q: 'Onde estão as políticas de segurança?',
      a: 'No Wizer. Todo mundo precisa dar ciência nas políticas novas até sexta (18/12). Se ainda não deu, faz hoje.',
      refs: ['POL.SI.01-065', 'POL.SI.15-064'],
      nota: 'O prazo de 18/12 é uma orientação interna; as políticas falam em disponibilização na plataforma de treinamento com registro de leitura.',
    },
    {
      q: 'Viu algo estranho, o que você faz?',
      a: 'Phishing, link suspeito, notebook perdido, senha que vazou, acesso que não reconhece: manda na hora um e-mail pro seguranca@avantsoft.com.br. Se digitou senha em lugar suspeito, troca a senha antes e avisa depois.',
      refs: ['PRC.SI.03-012', 'PRC.SI.03-018', 'PRC.SI.03-019', 'POL.SI.08-016'],
    },
    {
      q: 'Como você entra nos sistemas?',
      a: 'Pela conta Google da Avantsoft, com verificação em duas etapas ligada. Senha com pelo menos 12 caracteres, nunca compartilhada.',
      refs: ['POL.SI.08-029', 'POL.SI.08-019', 'POL.SI.08-013'],
    },
    {
      q: 'Como passa uma senha ou chave pra alguém?',
      a: 'Pelo 1Password. Nunca por Slack, e-mail ou WhatsApp. Se não tem acesso ao 1Password, pode falar que fala com a gestão.',
      refs: ['POL.SI.03-062', 'POL.SI.03-047', 'POL.SI.08-015', 'POL.SI.08-035'],
      nota: 'A POL.SI.08 diz que quem não tem acesso a um gerenciador homologado pede pelo sistema de chamados.',
    },
    {
      q: 'Como a informação é classificada?',
      a: 'Pública, Uso Interno, Restrita e Confidencial. Dado de cliente e dado pessoal são sempre protegidos. Arquivo de cliente só com pessoas convidadas, nunca com “qualquer pessoa com o link”. Classificação “Restrita” ou “Confidencial” sempre precisa estar descrita em documentos, mensagens ou e-mails, no topo do documento, por exemplo.',
      refs: ['POL.SI.03-021', 'POL.SI.03-025', 'POL.SI.02-069', 'POL.SI.03-033', 'POL.SI.03-034'],
      nota: 'Na POL.SI.03 o rótulo é obrigatório no documento (cabeçalho, rodapé ou primeiras linhas); em e-mails e mensagens, indicar no assunto é recomendado. A regra do “qualquer pessoa com o link” não aparece com esse texto nas políticas.',
    },
    {
      q: 'E quando você sai do computador?',
      a: 'Bloqueia a tela. Nos Macs da empresa ela bloqueia sozinha em 5 minutos. Se não estiver com Mac da empresa, configura o bloqueio automático em no máximo 5 minutos.',
      refs: ['POL.SI.05-038', 'POL.SI.06-018'],
    },
    {
      q: 'Sua máquina está protegida?',
      a: 'Mac da empresa: gerenciado pelo Mosyle. Máquina pessoal: antivírus Bitdefender, disco criptografado e sistema atualizado. Se não estiver assim, entre em contato com o Gabriel Nader ou a Kimberlly via Slack ainda hoje (18/12).',
      refs: ['POL.SI.07-013', 'POL.SI.06-014', 'POL.SI.06-015', 'POL.SI.06-019'],
      nota: 'As políticas falam em “antivírus corporativo fornecido pela AvantSoft”, sem citar a marca Bitdefender.',
    },
    {
      q: 'Pode usar IA no trabalho?',
      a: 'Só as ferramentas aprovadas na política de IA, e sem colocar dado de cliente em ferramenta que não esteja aprovada. Hoje temos Claude e Gemini, usados com e-mail corporativo.',
      refs: ['POL.SI.15-015', 'POL.SI.15-011', 'POL.SI.15-017', 'POL.SI.15-028'],
    },
  ],
  dev: [
    {
      q: 'Como o código entra na branch principal?',
      a: 'Todo código entra por PR com revisão de outra pessoa.',
      refs: ['POL.SI.04-023'],
    },
    {
      q: 'O que fazer com um alerta do Dependabot?',
      a: 'Corrige ou justifica no PR. Sempre na mesma semana em que foi aberto.',
      refs: ['POL.SI.04-047', 'POL.SI.04-048', 'POL.SI.04-060'],
      nota: 'O prazo de “mesma semana” é uma orientação interna. A POL.SI.04 define prazos por severidade (ex.: Crítica em até 48 horas úteis) e manda documentar e submeter ao Diretor de Operações o que não for corrigido no prazo.',
    },
    {
      q: 'O que precisa antes de um deploy em produção?',
      a: 'A aba “Gestão de mudança” preenchida e aprovada na lista de deploy.',
      refs: ['POL.SI.04-024'],
    },
  ],
  outro: 'Dúvidas? Entre em contato com o Gabriel Nader ou a Kimberlly via Slack. Valeu, time! 🚀',
};

/**
 * Mzen Painel · envio de e-mails pelo Gmail da Mzen.
 * O painel (Vercel) chama este endereço e o e-mail sai da sua conta do Gmail.
 *
 * Configuração (uma vez):
 * 1. Em "Configurações do projeto" (ícone de engrenagem) → "Propriedades do script",
 *    crie a propriedade SEGREDO com uma senha inventada por você.
 * 2. Implantar → Nova implantação → tipo "App da Web"
 *    Executar como: Eu · Quem pode acessar: Qualquer pessoa → Implantar → autorizar.
 * 3. Copie a URL do app da Web e cole na Vercel como GMAIL_URL.
 *    Cole a mesma senha do passo 1 na Vercel como GMAIL_SEGREDO.
 */
function doPost(e) {
  var saida = function (obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); };
  try {
    var d = JSON.parse(e.postData.contents);
    var segredo = PropertiesService.getScriptProperties().getProperty('SEGREDO');
    if (!segredo || d.segredo !== segredo) return saida({ok: false, erro: 'segredo inválido'});
    var para = [].concat(d.para).join(',');
    var opcoes = {htmlBody: d.html, name: d.nome || 'Mzen Marketing'};
    if (d.responderPara) opcoes.replyTo = d.responderPara;
    GmailApp.sendEmail(para, d.assunto, 'Abra este e-mail em um leitor com HTML.', opcoes);
    return saida({ok: true, restante_hoje: MailApp.getRemainingDailyQuota()});
  } catch (err) {
    return saida({ok: false, erro: String(err)});
  }
}
function doGet() { return ContentService.createTextOutput('Mzen Painel · envio de e-mail ativo'); }

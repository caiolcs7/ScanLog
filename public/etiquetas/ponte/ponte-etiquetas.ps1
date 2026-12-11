# Ponte das Etiquetas (ScanLog)
# Recebe, só deste computador (127.0.0.1:9123), as etiquetas da página
# https://caiolcs7.github.io/ScanLog/etiquetas/ e manda os comandos direto
# para a impressora (modo RAW, sem driver), como o Protheus faz.
# Não precisa de administrador. Para parar: feche o PowerShell oculto pelo
# Gerenciador de Tarefas ou rode desinstalar (instalar-ponte.bat /remover).
param([int]$Porta = 9123)

$codigo = @"
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Runtime.InteropServices;

public static class PonteEtiquetas {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DocInfo { public string Nome; public string Saida; public string Tipo; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool OpenPrinter(string nome, out IntPtr h, IntPtr padrao);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern int StartDocPrinter(IntPtr h, int nivel, [In] DocInfo di);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)]
  static extern bool WritePrinter(IntPtr h, byte[] dados, int n, out int escritos);

  static readonly string[] Origens = {
    "https://caiolcs7.github.io", "http://localhost:5173", "http://127.0.0.1:5173",
    "http://localhost:4173", "http://127.0.0.1:4173"
  };

  public static int Enviar(string impressora, byte[] dados) {
    IntPtr h;
    if (!OpenPrinter(impressora, out h, IntPtr.Zero))
      throw new Exception("Impressora nao encontrada: " + impressora);
    try {
      var di = new DocInfo { Nome = "Etiquetas ScanLog", Tipo = "RAW" };
      if (StartDocPrinter(h, 1, di) == 0) throw new Exception("A impressora recusou o trabalho.");
      int escritos = 0;
      StartPagePrinter(h);
      WritePrinter(h, dados, dados.Length, out escritos);
      EndPagePrinter(h);
      EndDocPrinter(h);
      return escritos;
    } finally { ClosePrinter(h); }
  }

  static string Json(string s) {
    var b = new StringBuilder("\"");
    foreach (char c in s) {
      if (c == '"' || c == '\\') b.Append('\\').Append(c);
      else if (c < 32) b.AppendFormat("\\u{0:x4}", (int)c);
      else b.Append(c);
    }
    return b.Append('"').ToString();
  }

  static void Responder(Stream s, int codigo, string origem, string corpo) {
    var dados = Encoding.UTF8.GetBytes(corpo ?? "");
    var cab = new StringBuilder();
    cab.Append("HTTP/1.1 " + codigo + (codigo == 200 ? " OK" : codigo == 204 ? " No Content" : " Erro") + "\r\n");
    if (origem != null) {
      cab.Append("Access-Control-Allow-Origin: " + origem + "\r\n");
      cab.Append("Vary: Origin\r\n");
      cab.Append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
      cab.Append("Access-Control-Allow-Headers: Content-Type\r\n");
      cab.Append("Access-Control-Allow-Private-Network: true\r\n");
      cab.Append("Access-Control-Max-Age: 600\r\n");
    }
    cab.Append("Content-Type: application/json; charset=utf-8\r\n");
    cab.Append("Content-Length: " + dados.Length + "\r\nConnection: close\r\n\r\n");
    var c = Encoding.ASCII.GetBytes(cab.ToString());
    s.Write(c, 0, c.Length);
    s.Write(dados, 0, dados.Length);
  }

  public static void Rodar(int porta, string[] impressoras) {
    var ouvinte = new TcpListener(IPAddress.Loopback, porta);
    ouvinte.Start();
    while (true) {
      using (var cliente = ouvinte.AcceptTcpClient()) {
        try { Atender(cliente, impressoras); } catch { }
      }
    }
  }

  static void Atender(TcpClient cliente, string[] impressoras) {
    cliente.ReceiveTimeout = 10000;
    var s = cliente.GetStream();
    var buf = new MemoryStream();
    var tmp = new byte[8192];
    int fim = -1;
    while (fim < 0) {
      int n = s.Read(tmp, 0, tmp.Length);
      if (n <= 0) return;
      buf.Write(tmp, 0, n);
      var t = Encoding.ASCII.GetString(buf.GetBuffer(), 0, (int)buf.Length);
      fim = t.IndexOf("\r\n\r\n");
      if (buf.Length > 65536 && fim < 0) return;
    }
    var bruto = buf.ToArray();
    var cabecalho = Encoding.ASCII.GetString(bruto, 0, fim);
    var linhas = cabecalho.Split(new[] { "\r\n" }, StringSplitOptions.None);
    var partes = linhas[0].Split(' ');
    string metodo = partes[0], alvo = partes.Length > 1 ? partes[1] : "/";
    string origem = null; int tamanho = 0;
    foreach (var l in linhas) {
      int i = l.IndexOf(':');
      if (i < 0) continue;
      var k = l.Substring(0, i).Trim().ToLowerInvariant();
      var v = l.Substring(i + 1).Trim();
      if (k == "origin") origem = v;
      if (k == "content-length") int.TryParse(v, out tamanho);
    }
    string permitida = null;
    if (origem != null) foreach (var o in Origens) if (o == origem) permitida = o;
    if (origem != null && permitida == null) { Responder(s, 403, null, "{\"ok\":false,\"erro\":\"origem nao permitida\"}"); return; }
    if (tamanho > 4 * 1024 * 1024) { Responder(s, 413, permitida, "{\"ok\":false,\"erro\":\"arquivo grande demais\"}"); return; }

    if (metodo == "OPTIONS") { Responder(s, 204, permitida, ""); return; }
    string caminho = alvo, consulta = "";
    int q = alvo.IndexOf('?');
    if (q >= 0) { caminho = alvo.Substring(0, q); consulta = alvo.Substring(q + 1); }

    if (metodo == "GET" && caminho == "/status") {
      var b = new StringBuilder("{\"ok\":true,\"versao\":1,\"impressoras\":[");
      for (int i = 0; i < impressoras.Length; i++) { if (i > 0) b.Append(','); b.Append(Json(impressoras[i])); }
      Responder(s, 200, permitida, b.Append("]}").ToString());
      return;
    }
    if (metodo == "POST" && caminho == "/imprimir") {
      if (permitida == null) { Responder(s, 403, null, "{\"ok\":false,\"erro\":\"sem origem\"}"); return; }
      string impressora = null;
      foreach (var par in consulta.Split('&')) {
        var kv = par.Split(new[] { '=' }, 2);
        if (kv.Length == 2 && kv[0] == "impressora") impressora = Uri.UnescapeDataString(kv[1].Replace('+', ' '));
      }
      var corpo = new MemoryStream();
      corpo.Write(bruto, fim + 4, bruto.Length - fim - 4);
      while (corpo.Length < tamanho) {
        int n = s.Read(tmp, 0, tmp.Length);
        if (n <= 0) break;
        corpo.Write(tmp, 0, n);
      }
      try {
        if (string.IsNullOrEmpty(impressora)) throw new Exception("Escolha a impressora.");
        int escritos = Enviar(impressora, corpo.ToArray());
        Responder(s, 200, permitida, "{\"ok\":true,\"bytes\":" + escritos + "}");
      } catch (Exception e) {
        Responder(s, 500, permitida, "{\"ok\":false,\"erro\":" + Json(e.Message) + "}");
      }
      return;
    }
    Responder(s, 404, permitida, "{\"ok\":false,\"erro\":\"caminho desconhecido\"}");
  }
}
"@

Add-Type -TypeDefinition $codigo -Language CSharp
$impressoras = @(Get-Printer | Select-Object -ExpandProperty Name)
[PonteEtiquetas]::Rodar($Porta, $impressoras)

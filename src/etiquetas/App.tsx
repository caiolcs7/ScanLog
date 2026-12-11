import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  MapPin,
  Minus,
  Package,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  buscarCodigos,
  catalogo,
  filtrar,
  type Catalogo,
  type Item,
} from './dados';
import {
  descritivoLimpo,
  etiquetaEndereco,
  etiquetaProduto,
  partesEndereco,
  trabalho,
  type Etiqueta,
} from './etiqueta';
import { lerPlanilha } from './planilha';
import { baixar, imprimir, status, type Status } from './ponte';
import { Previa } from './Previa';

type Tipo = 'produto' | 'endereco';
type NaFila = {
  id: string;
  tipo: Tipo;
  codigo: string;
  descricao: string | null;
  peso_liquido: number | null;
  qtd: number;
  achado: boolean;
};
const FILA = 'scanlog-etiquetas-fila',
  IMPRESSORA = 'scanlog-etiquetas-impressora';
const ehEndereco = (c: string) =>
  partesEndereco(c) != null || /^R\d+A\d/.test(c);

function etiquetaDe(i: NaFila): Etiqueta {
  return i.tipo === 'endereco'
    ? etiquetaEndereco(i.codigo)
    : etiquetaProduto(i);
}
const plural = (n: number, um: string, varios: string) =>
  `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

export function App() {
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [lidos, setLidos] = useState(0);
  const [erro, setErro] = useState('');
  const [aba, setAba] = useState<Tipo>('produto');
  const [q, setQ] = useState('');
  const [fila, setFila] = useState<NaFila[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(FILA) ?? '[]') as NaFila[];
    } catch {
      return [];
    }
  });
  const [foco, setFoco] = useState<string | null>(null);
  const [ponte, setPonte] = useState<Status | null>(null);
  const [impressora, setImpressora] = useState(
    () => localStorage.getItem(IMPRESSORA) ?? '',
  );
  const [aviso, setAviso] = useState<{ t: string; tipo: 'ok' | 'erro' } | null>(
    null,
  );
  const [enviando, setEnviando] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  const busca = useRef<HTMLInputElement>(null);

  const carregar = useCallback((forcar: boolean) => {
    setErro('');
    setLidos(0);
    if (forcar) setCat(null);
    catalogo(forcar, setLidos)
      .then(setCat)
      .catch(() =>
        setErro(
          'Não foi possível baixar os códigos. Confira a internet e tente de novo.',
        ),
      );
  }, []);
  useEffect(() => carregar(false), [carregar]);

  const verPonte = useCallback(async () => {
    const s = await status();
    setPonte(s);
    if (s.ok && s.impressoras.length) {
      setImpressora((atual) => {
        if (atual && s.impressoras.includes(atual)) return atual;
        return (
          s.impressoras.find((n) => /argox.*(os-?214|ppla)/i.test(n)) ??
          s.impressoras.find((n) => /argox/i.test(n)) ??
          s.impressoras[0]
        );
      });
    }
  }, []);
  useEffect(() => {
    verPonte();
    const t = setInterval(verPonte, 15000);
    return () => clearInterval(t);
  }, [verPonte]);
  useEffect(() => localStorage.setItem(FILA, JSON.stringify(fila)), [fila]);
  useEffect(() => {
    if (impressora) localStorage.setItem(IMPRESSORA, impressora);
  }, [impressora]);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(
      () => setAviso(null),
      aviso.tipo === 'erro' ? 7000 : 3500,
    );
    return () => clearTimeout(t);
  }, [aviso]);

  const porCodigo = useMemo(
    () => new Map((cat?.produtos ?? []).map((p) => [p.codigo, p])),
    [cat],
  );
  const resultados = useMemo(() => {
    if (!cat) return [];
    return aba === 'produto'
      ? filtrar(cat.produtos, q, (p) => `${p.codigo} ${p.descricao ?? ''}`)
      : filtrar(
          cat.enderecos,
          q,
          (e) => `${e.endereco} ${e.codigos.join(' ')}`,
        );
  }, [cat, aba, q]);

  // Itens que entraram na fila antes do catálogo carregar ganham descritivo e peso depois.
  useEffect(() => {
    if (!porCodigo.size) return;
    setFila((f) => {
      let mudou = false;
      const out = f.map((x) => {
        const p =
          x.tipo === 'produto' && !x.descricao
            ? porCodigo.get(x.codigo)
            : undefined;
        if (!p) return x;
        mudou = true;
        return {
          ...x,
          descricao: p.descricao,
          peso_liquido: p.peso_liquido,
          achado: true,
        };
      });
      return mudou ? out : f;
    });
  }, [porCodigo]);

  const adicionar = useCallback((novos: Omit<NaFila, 'id'>[]) => {
    setFila((f) => {
      const out = [...f];
      for (const n of novos) {
        const i = out.findIndex(
          (x) => x.tipo === n.tipo && x.codigo === n.codigo,
        );
        if (i >= 0)
          out[i] = { ...out[i], qtd: Math.min(999, out[i].qtd + n.qtd) };
        else out.push({ ...n, id: `${n.tipo}:${n.codigo}` });
      }
      return out;
    });
    if (novos.length === 1) setFoco(`${novos[0].tipo}:${novos[0].codigo}`);
  }, []);
  const addProduto = (p: Item) =>
    adicionar([
      {
        tipo: 'produto',
        codigo: p.codigo,
        descricao: p.descricao,
        peso_liquido: p.peso_liquido ?? null,
        qtd: 1,
        achado: true,
      },
    ]);
  const addEndereco = (e: string) =>
    adicionar([
      {
        tipo: 'endereco',
        codigo: e,
        descricao: null,
        peso_liquido: null,
        qtd: 1,
        achado: true,
      },
    ]);

  const importar = async (f: File) => {
    try {
      const linhas = await lerPlanilha(f);
      if (!linhas.length) {
        setAviso({ t: 'Não achei códigos nessa planilha.', tipo: 'erro' });
        return;
      }
      const faltam = linhas
        .filter((l) => !ehEndereco(l.codigo) && !porCodigo.has(l.codigo))
        .map((l) => l.codigo);
      const extras = new Map<string, Item>();
      if (faltam.length)
        for (const p of await buscarCodigos(faltam).catch(() => []))
          extras.set(p.codigo, p);
      let semCadastro = 0;
      adicionar(
        linhas.map((l) => {
          if (ehEndereco(l.codigo))
            return {
              tipo: 'endereco',
              codigo: l.codigo,
              descricao: null,
              peso_liquido: null,
              qtd: l.qtd,
              achado: true,
            };
          const p = porCodigo.get(l.codigo) ?? extras.get(l.codigo);
          if (!p) semCadastro++;
          return {
            tipo: 'produto',
            codigo: l.codigo,
            descricao: p?.descricao ?? null,
            peso_liquido: p?.peso_liquido ?? null,
            qtd: l.qtd,
            achado: !!p,
          };
        }),
      );
      const total = linhas.reduce((s, l) => s + l.qtd, 0);
      setAviso({
        t:
          `${plural(linhas.length, 'código adicionado', 'códigos adicionados')} (${plural(total, 'etiqueta', 'etiquetas')}).` +
          (semCadastro
            ? ` ${plural(semCadastro, 'não está', 'não estão')} no Protheus: sai só o código.`
            : ''),
        tipo: semCadastro ? 'erro' : 'ok',
      });
    } catch {
      setAviso({
        t: 'Não consegui ler essa planilha. Use .xlsx ou .csv.',
        tipo: 'erro',
      });
    }
  };

  const total = fila.reduce((s, i) => s + i.qtd, 0);
  const focado =
    fila.find((i) => i.id === foco) ?? fila[fila.length - 1] ?? null;
  const etiquetaFocada = useMemo(
    () => (focado ? etiquetaDe(focado) : null),
    [focado],
  );
  const comandos = () =>
    trabalho(fila.map((i) => ({ etiqueta: etiquetaDe(i), copias: i.qtd })));

  const enviar = async () => {
    if (!fila.length) return;
    if (!ponte?.ok || !impressora) {
      setAjuda(true);
      return;
    }
    setEnviando(true);
    try {
      await imprimir(impressora, comandos());
      setAviso({
        t: `${plural(total, 'etiqueta enviada', 'etiquetas enviadas')} para ${impressora}.`,
        tipo: 'ok',
      });
    } catch (e) {
      setAviso({
        t: (e as Error).message || 'Falha ao imprimir.',
        tipo: 'erro',
      });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div
      className={`tela${arrastando ? ' arrastando' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setArrastando(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setArrastando(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setArrastando(false);
        const f = e.dataTransfer.files[0];
        if (f) importar(f);
      }}
    >
      <header className="topo">
        <div className="marca">
          <img
            src={`${import.meta.env.BASE_URL}logo.svg`}
            alt=""
            width={28}
            height={28}
          />
          <div>
            <h1>Etiquetas</h1>
            <p>Argox OS-214 plus · 80 × 26 mm</p>
          </div>
        </div>
        <div className="impressora">
          {ponte?.ok ? (
            <>
              <span className="ponto ok" aria-hidden />
              <label className="sr" htmlFor="imp">
                Impressora
              </label>
              <select
                id="imp"
                value={impressora}
                onChange={(e) => setImpressora(e.target.value)}
              >
                {ponte.impressoras.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </>
          ) : (
            <button className="btn texto" onClick={() => setAjuda(true)}>
              <span className="ponto alerta" aria-hidden />
              {ponte ? 'Impressora não conectada' : 'Procurando impressora…'}
            </button>
          )}
        </div>
      </header>

      <main className="grade">
        <section
          className="painel catalogo"
          aria-label="Buscar códigos e endereços"
        >
          <div className="abas" role="tablist">
            {(
              [
                ['produto', 'Produtos', Package, cat?.produtos.length],
                ['endereco', 'Endereços', MapPin, cat?.enderecos.length],
              ] as const
            ).map(([id, nome, Icone, n]) => (
              <button
                key={id}
                role="tab"
                aria-selected={aba === id}
                className={aba === id ? 'ativa' : ''}
                onClick={() => {
                  setAba(id);
                  busca.current?.focus();
                }}
              >
                <Icone size={16} aria-hidden />
                {nome}
                {n != null && (
                  <span className="conta">{n.toLocaleString('pt-BR')}</span>
                )}
              </button>
            ))}
          </div>
          <div className="busca">
            <Search size={18} aria-hidden />
            <input
              ref={busca}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={
                aba === 'produto'
                  ? 'Código ou parte do descritivo'
                  : 'Endereço ou código guardado nele'
              }
              aria-label="Buscar"
              autoFocus
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const t = q.trim().toUpperCase();
                if (!t) return;
                const r = resultados[0];
                if (aba === 'produto') {
                  const exato = porCodigo.get(t);
                  if (exato) addProduto(exato);
                  else if (r && (r as Item).codigo) addProduto(r as Item);
                  else
                    void buscarCodigos([t])
                      .catch(() => [] as Item[])
                      .then((l) => {
                        const p = l.find((x) => x.codigo === t);
                        if (p) addProduto(p);
                        else
                          adicionar([
                            {
                              tipo: 'produto',
                              codigo: t,
                              descricao: null,
                              peso_liquido: null,
                              qtd: 1,
                              achado: false,
                            },
                          ]);
                      });
                } else
                  addEndereco(r ? (r as { endereco: string }).endereco : t);
                setQ('');
              }}
            />
          </div>
          <button
            className="btn planilha"
            onClick={() => arquivo.current?.click()}
          >
            <span className="xl" aria-hidden>
              <FileSpreadsheet size={18} />
            </span>
            Importar do Excel
            <small>código e quantidade · .xlsx ou .csv</small>
          </button>
          <input
            ref={arquivo}
            type="file"
            accept=".xlsx,.csv,.txt"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importar(f);
              e.target.value = '';
            }}
          />

          <div className="lista" aria-live="polite">
            {!cat && !erro && (
              <p className="vazio">
                Baixando códigos do Protheus…{' '}
                {lidos ? plural(lidos, 'código', 'códigos') : ''}
              </p>
            )}
            {erro && (
              <p className="vazio erro">
                {erro}{' '}
                <button className="btn texto" onClick={() => carregar(true)}>
                  Tentar de novo
                </button>
              </p>
            )}
            {cat && !resultados.length && (
              <p className="vazio">
                Nada encontrado.{' '}
                {aba === 'produto' &&
                  q.trim() &&
                  'Aperte Enter para imprimir esse código mesmo assim.'}
              </p>
            )}
            <ul>
              {aba === 'produto'
                ? (resultados as Item[]).map((p) => (
                    <li key={p.codigo}>
                      <button className="linha" onClick={() => addProduto(p)}>
                        <span className="cod">{p.codigo}</span>
                        <span className="desc">
                          {descritivoLimpo(p.descricao) || 'Sem descritivo'}
                        </span>
                        <Plus
                          size={18}
                          className="mais"
                          aria-label="Adicionar à fila"
                        />
                      </button>
                    </li>
                  ))
                : (resultados as Catalogo['enderecos']).map((e) => (
                    <li key={e.endereco}>
                      <button
                        className="linha"
                        onClick={() => addEndereco(e.endereco)}
                      >
                        <span className="cod">{e.endereco}</span>
                        <span className="desc">
                          {plural(e.codigos.length, 'código', 'códigos')}:{' '}
                          {e.codigos.slice(0, 3).join(', ')}
                          {e.codigos.length > 3 ? '…' : ''}
                        </span>
                        <Plus
                          size={18}
                          className="mais"
                          aria-label="Adicionar à fila"
                        />
                      </button>
                    </li>
                  ))}
            </ul>
          </div>
          {cat && (
            <p className="rodape-lista">
              Atualizado{' '}
              {new Date(cat.em).toLocaleString('pt-BR', {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
              <button
                className="btn icone"
                onClick={() => carregar(true)}
                aria-label="Baixar de novo"
              >
                <RefreshCw size={15} />
              </button>
            </p>
          )}
        </section>

        <section className="painel fila" aria-label="Fila de impressão">
          <div className="previa-caixa">
            <Previa
              etiqueta={etiquetaFocada}
              rotulo={
                focado ? `Prévia da etiqueta ${focado.codigo}` : 'Fila vazia'
              }
            />
            {!focado && (
              <p className="previa-vazia">
                Escolha um código ou endereço para ver a etiqueta.
              </p>
            )}
          </div>

          <div className="fila-cab">
            <h2>Fila</h2>
            {fila.length > 0 && (
              <button className="btn texto" onClick={() => setFila([])}>
                Limpar
              </button>
            )}
          </div>
          <ul className="itens">
            {fila.map((i) => (
              <li key={i.id} className={i.id === focado?.id ? 'foco' : ''}>
                <button className="item-nome" onClick={() => setFoco(i.id)}>
                  {i.tipo === 'endereco' ? (
                    <MapPin size={15} aria-hidden />
                  ) : (
                    <Package size={15} aria-hidden />
                  )}
                  <span className="cod">{i.codigo}</span>
                  {!i.achado && <span className="selo">fora do Protheus</span>}
                </button>
                <div
                  className="qtd"
                  role="group"
                  aria-label={`Quantidade de ${i.codigo}`}
                >
                  <button
                    className="btn icone"
                    aria-label="Menos uma"
                    onClick={() =>
                      setFila((f) =>
                        f.map((x) =>
                          x.id === i.id
                            ? { ...x, qtd: Math.max(1, x.qtd - 1) }
                            : x,
                        ),
                      )
                    }
                  >
                    <Minus size={15} />
                  </button>
                  <input
                    inputMode="numeric"
                    value={i.qtd}
                    aria-label="Etiquetas"
                    onChange={(e) => {
                      const n = Math.max(
                        1,
                        Math.min(
                          999,
                          Number(e.target.value.replace(/\D/g, '')) || 1,
                        ),
                      );
                      setFila((f) =>
                        f.map((x) => (x.id === i.id ? { ...x, qtd: n } : x)),
                      );
                    }}
                  />
                  <button
                    className="btn icone"
                    aria-label="Mais uma"
                    onClick={() =>
                      setFila((f) =>
                        f.map((x) =>
                          x.id === i.id
                            ? { ...x, qtd: Math.min(999, x.qtd + 1) }
                            : x,
                        ),
                      )
                    }
                  >
                    <Plus size={15} />
                  </button>
                </div>
                <button
                  className="btn icone tirar"
                  aria-label={`Tirar ${i.codigo} da fila`}
                  onClick={() => setFila((f) => f.filter((x) => x.id !== i.id))}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
            {!fila.length && <li className="vazio">A fila está vazia.</li>}
          </ul>

          <div className="acoes">
            <button
              className="btn primario"
              disabled={!fila.length || enviando}
              onClick={enviar}
            >
              <Printer size={18} aria-hidden />
              {enviando
                ? 'Enviando…'
                : fila.length
                  ? `Imprimir ${plural(total, 'etiqueta', 'etiquetas')}`
                  : 'Imprimir'}
            </button>
            <button
              className="btn"
              disabled={!fila.length}
              onClick={() => baixar(comandos())}
            >
              <Download size={17} aria-hidden />
              Baixar arquivo
            </button>
          </div>
        </section>
      </main>

      {aviso && (
        <div className={`aviso ${aviso.tipo}`} role="status">
          {aviso.t}
        </div>
      )}
      {arrastando && (
        <div className="soltar">Solte a planilha para adicionar à fila</div>
      )}

      {ajuda && (
        <div className="fundo" onClick={() => setAjuda(false)}>
          <div
            className="dialogo"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ajuda-t"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="btn icone fechar"
              aria-label="Fechar"
              onClick={() => setAjuda(false)}
            >
              <X size={18} />
            </button>
            <h2 id="ajuda-t">Ligar a impressora a esta página</h2>
            <p>
              Para imprimir direto na Argox, o computador precisa de um programa
              pequeno, a <b>ponte</b>. Ele recebe as etiquetas desta página e
              manda para a impressora. Instale uma vez em cada computador:
            </p>
            <ol>
              <li>
                Baixe o{' '}
                <a
                  href={`${import.meta.env.BASE_URL}etiquetas/ponte/instalar-ponte.bat`}
                  download
                >
                  instalador da ponte
                </a>{' '}
                e o{' '}
                <a
                  href={`${import.meta.env.BASE_URL}etiquetas/ponte/ponte-etiquetas.ps1`}
                  download
                >
                  programa da ponte
                </a>
                , e deixe os dois na mesma pasta.
              </li>
              <li>
                Dê dois cliques no <b>instalar-ponte.bat</b>. Ela já abre e
                passa a abrir sozinha ao ligar o PC.
              </li>
              <li>
                Volte aqui. Se o navegador perguntar se pode acessar
                dispositivos da rede local, clique em <b>Permitir</b>.
              </li>
            </ol>
            <p className="nota">
              Sem a ponte, use <b>Baixar arquivo</b> e envie o arquivo para a
              impressora.
            </p>
            <button
              className="btn primario"
              onClick={() => {
                setAjuda(false);
                verPonte();
              }}
            >
              Já instalei, procurar de novo
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

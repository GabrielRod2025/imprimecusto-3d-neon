import { apiFetch } from '../lib/apiFetch';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Clapperboard,
  Sparkles,
  Copy,
  Check,
  Wand2,
  Image as ImageIcon,
  FileText,
  Upload,
  Download,
  ExternalLink,
  Volume2,
  Layers,
  CheckCircle2,
  Sliders,
  Film
} from 'lucide-react';
import type { MercadoLivreBotListingAudit } from '../types';

interface MercadoLivreProductVideoCreatorProps {
  audit: MercadoLivreBotListingAudit;
  currentTitle: string;
  editedAttributes: Record<string, string>;
  safeToast: (msg: string) => void;
}

export const MercadoLivreProductVideoCreator: React.FC<MercadoLivreProductVideoCreatorProps> = ({
  audit,
  currentTitle,
  editedAttributes,
  safeToast
}) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [activePromptTab, setActivePromptTab] = useState<'master' | 'scenes'>('master');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customUploadedPhotos, setCustomUploadedPhotos] = useState<string[]>([]);
  const [selectedPrimaryPhotoIdx, setSelectedPrimaryPhotoIdx] = useState<number>(0);
  const [downloadingImageIdx, setDownloadingImageIdx] = useState<number | null>(null);
  const [promptGeneratedFlash, setPromptGeneratedFlash] = useState(false);

  // Extract real photos from listing + any custom uploaded photos
  const availablePhotos = useMemo(() => {
    const rawPics =
      audit.pictures && audit.pictures.length > 0
        ? audit.pictures
        : audit.thumbnail
        ? [audit.thumbnail]
        : [];
    const normalized = rawPics
      .map(u => String(u || '').trim().replace(/^http:\/\//i, 'https://'))
      .filter(Boolean);
    return [...customUploadedPhotos, ...normalized];
  }, [audit.pictures, audit.thumbnail, customUploadedPhotos]);

  // Extract real product attributes from editedAttributes & audit.allCategoryFields
  const autoExtractedInfo = useMemo(() => {
    const cleanTitle = (currentTitle || audit.title || 'Produto Premium').trim();

    const filledPairs: { name: string; value: string }[] = [];
    for (const field of audit.allCategoryFields || []) {
      const val = (editedAttributes[field.id] ?? field.currentValue ?? '').trim();
      if (val && val.toLowerCase() !== 'não informado' && val.length > 1) {
        filledPairs.push({ name: field.name, value: val });
      }
    }

    const findAttr = (keywords: string[]) => {
      const found = filledPairs.find(p =>
        keywords.some(k => p.name.toLowerCase().includes(k.toLowerCase()))
      );
      return found ? `${found.name}: ${found.value}` : '';
    };

    const brand =
      filledPairs.find(p => p.name.toLowerCase().includes('marca'))?.value || '';
    const model =
      filledPairs.find(p => p.name.toLowerCase().includes('modelo'))?.value || '';
    const material =
      filledPairs.find(p => p.name.toLowerCase().includes('material'))?.value || '';

    const topSpecs = filledPairs
      .filter(
        p =>
          !['gtin', 'código universal', 'sku', 'mpn', 'condição'].some(skip =>
            p.name.toLowerCase().includes(skip)
          )
      )
      .slice(0, 5)
      .map(p => `${p.name} ${p.value}`);

    const caracteristicasReais =
      topSpecs.length > 0
        ? topSpecs.join(', ')
        : `Acabamento original de alta precisão, design fiel às especificações de ${cleanTitle}`;

    const singleDestaqueCaracteristica =
      material
        ? `estrutura em ${material} e acabamento de alta precisão`
        : topSpecs[0]
        ? topSpecs[0].toLowerCase()
        : `construção robusta e acabamento de alto padrão`;

    const categoryLeaf =
      (audit.categoryPath || '').split('>').pop()?.trim() || 'uso profissional e diário';

    const finalidadeReal = `proporcionar máximo desempenho, praticidade e confiabilidade em ${categoryLeaf.toLowerCase()}`;

    const beneficiosComprovados = `alta durabilidade, encaixe e funcionamento precisos, segurança no uso diário e excelente custo-benefício comprovado`;

    const singleBeneficioComprovado = `máxima eficiência, resistência superior e resultado profissional no dia a dia`;

    const utilizacaoPratica = `Aplicação direta em ${categoryLeaf.toLowerCase()}, respeitando rigorosamente o formato, os componentes reais e a ergonomia original do ${cleanTitle}${
      brand ? ` (${brand}${model ? ` ${model}` : ''})` : ''
    }`;

    const visualAppearanceHint = findAttr(['cor', 'material', 'acabamento', 'estilo', 'formato'])
      ? `Fidelidade absoluta à foto de referência (${findAttr(['cor', 'material', 'acabamento', 'estilo', 'formato'])})`
      : 'Fidelidade 100% idêntica à foto real do anúncio anexada como imagem de referência';

    return {
      nome: cleanTitle,
      caracteristicasReais,
      beneficiosComprovados,
      utilizacaoPratica,
      finalidadeReal,
      singleDestaqueCaracteristica,
      singleBeneficioComprovado,
      visualAppearanceHint
    };
  }, [currentTitle, audit.title, audit.allCategoryFields, audit.categoryPath, editedAttributes]);

  const [productName, setProductName] = useState(autoExtractedInfo.nome);
  const [realCharacteristics, setRealCharacteristics] = useState(
    autoExtractedInfo.caracteristicasReais
  );
  const [provenBenefits, setProvenBenefits] = useState(autoExtractedInfo.beneficiosComprovados);
  const [productUsage, setProductUsage] = useState(autoExtractedInfo.utilizacaoPratica);
  const [realPurpose, setRealPurpose] = useState(autoExtractedInfo.finalidadeReal);
  const [highlightCharacteristic, setHighlightCharacteristic] = useState(
    autoExtractedInfo.singleDestaqueCaracteristica
  );
  const [highlightBenefit, setHighlightBenefit] = useState(
    autoExtractedInfo.singleBeneficioComprovado
  );

  // Sync when title or attributes update
  useEffect(() => {
    setProductName(autoExtractedInfo.nome);
    setRealCharacteristics(autoExtractedInfo.caracteristicasReais);
    setProvenBenefits(autoExtractedInfo.beneficiosComprovados);
    setProductUsage(autoExtractedInfo.utilizacaoPratica);
    setRealPurpose(autoExtractedInfo.finalidadeReal);
    setHighlightCharacteristic(autoExtractedInfo.singleDestaqueCaracteristica);
    setHighlightBenefit(autoExtractedInfo.singleBeneficioComprovado);
  }, [autoExtractedInfo]);

  // Narration lines for each 8-second scene
  const sceneNarrations = useMemo(() => {
    return [
      `Conheça o ${productName}, desenvolvido para ${realPurpose}.`,
      `Com ${highlightCharacteristic}, ele oferece ${highlightBenefit}.`,
      `Confira todos os detalhes e descubra como esse produto pode atender às suas necessidades.`
    ];
  }, [productName, realPurpose, highlightCharacteristic, highlightBenefit]);

  // Build the exact Master Advertising Director Prompt requested by the user
  const generatedDirectorPrompt = useMemo(() => {
    return `Atue como um diretor de publicidade especializado em vídeos de alta conversão para e-commerce e Mercado Livre.

Crie um comercial cinematográfico hiper-realista para o produto apresentado na imagem de referência.

INFORMAÇÕES DO PRODUTO

Nome: ${productName}

Principais características: ${realCharacteristics}

Benefícios: ${provenBenefits}

Utilização: ${productUsage}

DIREÇÃO CRIATIVA

Produza três sequências de vídeo de aproximadamente 8 segundos cada, para posterior montagem em um único comercial de 24 segundos. Caso a ferramenta gere apenas uma sequência por vez, produza as cenas individualmente, mantendo absoluta continuidade visual do produto.

CENA 1 — APRESENTAÇÃO PREMIUM (0–8 segundos)

O produto aparece em um estúdio publicitário sofisticado, com iluminação cinematográfica suave.

A câmera realiza um movimento lento e elegante de aproximação (slow dolly-in), seguido de um discreto movimento lateral para revelar a profundidade do objeto.

Destaque sua aparência real, acabamento e design.

Narração em português brasileiro, voz profissional e natural:

"${sceneNarrations[0]}"

CENA 2 — DEMONSTRAÇÃO E BENEFÍCIO (8–16 segundos)

Mostre o produto em um ambiente realista e adequado ao seu uso.

Demonstre sua aplicação prática, respeitando rigorosamente o funcionamento verdadeiro e os componentes existentes.

Utilize enquadramentos próximos para revelar seus detalhes, materiais e funcionalidades.

Movimentos de câmera fluidos, naturais e profissionais.

Narração:

"${sceneNarrations[1]}"

CENA 3 — DETALHES E ENCERRAMENTO (16–24 segundos)

Retorne a um cenário publicitário elegante.

Realize uma tomada final destacando o produto em sua totalidade, com iluminação que evidencie seus detalhes.

A câmera se aproxima lentamente, encerrando com o produto centralizado e completamente visível.

Narração:

"${sceneNarrations[2]}"

REQUISITOS TÉCNICOS

Formato vertical 9:16.

Resolução 1080 × 1920 ou superior.

Estética cinematográfica e hiper-realista.

Movimentos suaves de câmera.

Iluminação profissional.

Áudio e narração em português brasileiro, com pronúncia natural.

Trilha instrumental discreta, original e sem direitos autorais de terceiros.

Edição dinâmica, com transições naturais.

Produto sempre em destaque.

RESTRIÇÕES OBRIGATÓRIAS

Não modificar formato, dimensões, cores, textura, logotipos ou características do produto original.

Não inventar funcionalidades, acessórios, componentes, resultados ou benefícios.

Não apresentar produtos diferentes do anunciado.

Não criar deformações, duplicações, movimentos impossíveis ou erros anatômicos.

Não inserir preços, descontos, promoções, telefones, WhatsApp, links externos ou marcas d'água.

Não gerar textos na tela. As legendas serão adicionadas posteriormente na edição.`;
  }, [productName, realCharacteristics, provenBenefits, productUsage, sceneNarrations]);

  // Individual 8s Prompts tailored for Google Flow Scenebuilder / Image-to-Video per scene
  const googleFlowScenePrompts = useMemo(() => {
    const photo1 = availablePhotos[selectedPrimaryPhotoIdx] || availablePhotos[0] || '';
    const photo2 = availablePhotos[(selectedPrimaryPhotoIdx + 1) % Math.max(1, availablePhotos.length)] || photo1;
    const photo3 = availablePhotos[(selectedPrimaryPhotoIdx + 2) % Math.max(1, availablePhotos.length)] || photo1;

    return [
      {
        sceneNumber: 1,
        timeRange: '0–8 segundos',
        title: 'CENA 1 — APRESENTAÇÃO PREMIUM (Estúdio Publicitário)',
        photoUrl: photo1,
        narration: sceneNarrations[0],
        flowTip: 'No Google Flow: escolha "Frames to Video" ou "Ingredients to Video", envie a Foto de Referência 1 e cole este prompt.',
        prompt: `Atue como um diretor de publicidade especializado em vídeos de alta conversão para e-commerce e Mercado Livre.
Crie a CENA 1 (0 a 8 segundos) de um comercial cinematográfico hiper-realista em formato vertical 9:16 (1080x1920) para o produto exato apresentado na imagem de referência.

PRODUTO: ${productName}
CARACTERÍSTICAS REAIS: ${realCharacteristics}

DIREÇÃO DA CENA 1 — APRESENTAÇÃO PREMIUM (0–8 segundos):
- O produto aparece em um estúdio publicitário sofisticado, com iluminação cinematográfica suave.
- A câmera realiza um movimento lento e elegante de aproximação (slow dolly-in), seguido de um discreto movimento lateral (orbital) para revelar a profundidade do objeto.
- Destaque sua aparência real, acabamento e design mantendo 100% de fidelidade visual à imagem de referência.
- Narração em português brasileiro, voz profissional e natural: "${sceneNarrations[0]}"
- Trilha instrumental discreta e original de fundo.

RESTRIÇÕES OBRIGATÓRIAS:
- Não modificar formato, dimensões, cores, textura, logotipos ou características do produto original da foto.
- Não criar deformações, duplicações ou movimentos impossíveis.
- Não gerar textos na tela, legendas, preços ou marcas d'água.`
      },
      {
        sceneNumber: 2,
        timeRange: '8–16 segundos',
        title: 'CENA 2 — DEMONSTRAÇÃO E BENEFÍCIO (Ambiente Real de Uso)',
        photoUrl: photo2,
        narration: sceneNarrations[1],
        flowTip: 'No Google Flow Scenebuilder: clique em "+" / "Extend" ou adicione uma nova cena com a Foto de Referência e cole este prompt para manter continuidade visual.',
        prompt: `Atue como um diretor de publicidade especializado em vídeos de alta conversão para e-commerce e Mercado Livre.
Crie a CENA 2 (8 a 16 segundos) dando continuidade visual absoluta ao comercial cinematográfico hiper-realista em formato vertical 9:16 (1080x1920) para o produto apresentado na imagem de referência.

PRODUTO: ${productName}
CARACTERÍSTICAS REAIS: ${realCharacteristics}
BENEFÍCIOS COMPROVADOS: ${provenBenefits}
UTILIZAÇÃO PRÁTICA: ${productUsage}

DIREÇÃO DA CENA 2 — DEMONSTRAÇÃO E BENEFÍCIO (8–16 segundos):
- Mostre o produto em um ambiente realista e adequado ao seu uso (${productUsage}).
- Demonstre sua aplicação prática, respeitando rigorosamente o funcionamento verdadeiro e os componentes existentes.
- Utilize enquadramentos próximos (close-up cinematográfico) para revelar seus detalhes, materiais e funcionalidades.
- Movimentos de câmera fluidos, naturais e profissionais.
- Narração em português brasileiro, voz profissional e natural: "${sceneNarrations[1]}"
- Trilha instrumental discreta contínua.

RESTRIÇÕES OBRIGATÓRIAS:
- Não modificar formato, dimensões, cores, textura, logotipos ou características do produto original da foto.
- Não inventar funcionalidades, acessórios ou componentes.
- Não gerar textos na tela, legendas, preços ou marcas d'água.`
      },
      {
        sceneNumber: 3,
        timeRange: '16–24 segundos',
        title: 'CENA 3 — DETALHES E ENCERRAMENTO (Hero Shot Final)',
        photoUrl: photo3,
        narration: sceneNarrations[2],
        flowTip: 'No Google Flow Scenebuilder: adicione a 3ª sequência (16–24s) com a Foto de Referência para fechar o comercial único de 24 segundos.',
        prompt: `Atue como um diretor de publicidade especializado em vídeos de alta conversão para e-commerce e Mercado Livre.
Crie a CENA 3 (16 a 24 segundos — encerramento) mantendo continuidade visual absoluta no comercial cinematográfico hiper-realista em formato vertical 9:16 (1080x1920) para o produto apresentado na imagem de referência.

PRODUTO: ${productName}
CARACTERÍSTICAS REAIS: ${realCharacteristics}

DIREÇÃO DA CENA 3 — DETALHES E ENCERRAMENTO (16–24 segundos):
- Retorne a um cenário publicitário elegante de alto padrão.
- Realize uma tomada final destacando o produto em sua totalidade, com iluminação rim-light profissional que evidencie seus detalhes e textura original.
- A câmera se aproxima lentamente, encerrando com o produto centralizado e completamente visível (Hero Shot).
- Narração em português brasileiro, voz profissional e natural: "${sceneNarrations[2]}"
- Trilha instrumental discreta encerrando suavemente.

RESTRIÇÕES OBRIGATÓRIAS:
- Não modificar formato, dimensões, cores, textura, logotipos ou características do produto original da foto.
- Não criar deformações, duplicações ou erros anatômicos.
- Não gerar textos na tela, legendas, preços ou marcas d'água.`
      }
    ];
  }, [
    availablePhotos,
    selectedPrimaryPhotoIdx,
    productName,
    realCharacteristics,
    provenBenefits,
    productUsage,
    sceneNarrations
  ]);

  const handleCopyText = (text: string, id: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    safeToast(`${label} copiado! Agora cole no Google Flow junto com a imagem do produto.`);
    setTimeout(() => {
      setCopiedId(prev => (prev === id ? null : prev));
    }, 2800);
  };

  const handleSyncAndGeneratePrompt = () => {
    setProductName(autoExtractedInfo.nome);
    setRealCharacteristics(autoExtractedInfo.caracteristicasReais);
    setProvenBenefits(autoExtractedInfo.beneficiosComprovados);
    setProductUsage(autoExtractedInfo.utilizacaoPratica);
    setRealPurpose(autoExtractedInfo.finalidadeReal);
    setHighlightCharacteristic(autoExtractedInfo.singleDestaqueCaracteristica);
    setHighlightBenefit(autoExtractedInfo.singleBeneficioComprovado);
    setPromptGeneratedFlash(true);
    navigator.clipboard.writeText(generatedDirectorPrompt);
    setCopiedId('master');
    safeToast('Prompt para Google Flow atualizado com o Título + Ficha Técnica e copiado para sua área de transferência!');
    setTimeout(() => {
      setPromptGeneratedFlash(false);
      setCopiedId(prev => (prev === 'master' ? null : prev));
    }, 2800);
  };

  const handleUploadCustomPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    Array.from(files).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = ev => {
        const result = ev.target?.result;
        if (typeof result === 'string') {
          setCustomUploadedPhotos(prev => [result, ...prev]);
          setSelectedPrimaryPhotoIdx(0);
          safeToast('Foto de referência adicionada para uso com o Prompt do Google Flow!');
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleDownloadReferenceImage = async (rawUrl: string, index: number) => {
    if (!rawUrl) return;
    setDownloadingImageIdx(index);
    try {
      const fetchUrl = rawUrl.startsWith('data:')
        ? rawUrl
        : `/api/admin/mercadolivre/image-proxy?url=${encodeURIComponent(rawUrl)}`;
      const response = await apiFetch(fetchUrl);
      if (!response.ok) throw new Error('Falha ao baixar imagem');
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `referencia-google-flow-${audit.listingId || 'produto'}-foto-${index + 1}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
      safeToast(`Foto de referência #${index + 1} baixada! Envie esta imagem no Google Flow.`);
    } catch {
      safeToast('Não foi possível baixar diretamente. Clique com o botão direito na foto e escolha "Salvar imagem como...".');
    } finally {
      setDownloadingImageIdx(null);
    }
  };

  const speakPreviewNarration = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      safeToast('Navegador sem suporte a síntese de voz.');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const fullText = sceneNarrations.join(' ');
      const utter = new SpeechSynthesisUtterance(fullText);
      utter.lang = 'pt-BR';
      utter.rate = 1.02;
      const voices = window.speechSynthesis.getVoices();
      const ptVoice =
        voices.find(
          v =>
            v.lang.toLowerCase().includes('pt-br') &&
            (v.name.toLowerCase().includes('google') ||
              v.name.toLowerCase().includes('natural') ||
              v.name.toLowerCase().includes('francisca') ||
              v.name.toLowerCase().includes('antonio'))
        ) || voices.find(v => v.lang.toLowerCase().includes('pt'));
      if (ptVoice) utter.voice = ptVoice;
      window.speechSynthesis.speak(utter);
      safeToast('Reproduzindo prévia da narração PT-BR das 3 cenas...');
    } catch {
      // ignore
    }
  };

  const primaryPhotoUrl =
    availablePhotos[selectedPrimaryPhotoIdx] || availablePhotos[0] || '';

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-br from-fuchsia-950/50 via-slate-900/95 to-indigo-950/60 border border-fuchsia-500/40 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-fuchsia-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-fuchsia-500/25 shrink-0">
            <Clapperboard className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm sm:text-base font-black text-white">
                Gerador de Prompt para Google Flow (Vídeo Comercial 9:16 com Imagem)
              </h4>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">
                Google Flow • Image-to-Video • 24s (3 Cenas de 8s)
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              O BOT analisa o <strong>Título</strong>, a <strong>Ficha Técnica</strong> e as{' '}
              <strong>Fotos Reais do Produto</strong> e gera o Prompt Diretor de Publicidade pronto para usar no{' '}
              <strong className="text-fuchsia-300">Google Flow</strong> junto com a imagem de referência.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSyncAndGeneratePrompt}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-500 to-indigo-600 hover:from-fuchsia-400 hover:to-indigo-500 text-white font-black text-xs flex items-center gap-1.5 shadow-lg shadow-fuchsia-500/25 transition cursor-pointer"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Gerar e Copiar Prompt Google Flow</span>
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded(prev => !prev)}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 transition cursor-pointer"
          >
            {isExpanded ? 'Recolher Painel' : 'Abrir Prompt Google Flow'}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="space-y-5">
          {/* Passo a Passo Rápido para o Google Flow */}
          <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 text-xs">
              <div className="flex items-start gap-2 bg-black/30 p-2.5 rounded-xl border border-white/10">
                <span className="w-5 h-5 rounded-full bg-fuchsia-500 text-white font-black text-[11px] flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <strong className="text-white block">Baixe a Foto de Referência</strong>
                  <span className="text-slate-300 text-[11px]">
                    Escolha e baixe a foto real do produto abaixo para subir como imagem de referência no Google Flow.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 bg-black/30 p-2.5 rounded-xl border border-white/10">
                <span className="w-5 h-5 rounded-full bg-fuchsia-500 text-white font-black text-[11px] flex items-center justify-center shrink-0">
                  2
                </span>
                <div>
                  <strong className="text-white block">Copie o Prompt do BOT</strong>
                  <span className="text-slate-300 text-[11px]">
                    Use o Prompt Completo (24s) ou copie cena por cena (Cena 1, 2 e 3 de 8s cada) para o Scenebuilder.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2 bg-black/30 p-2.5 rounded-xl border border-white/10">
                <span className="w-5 h-5 rounded-full bg-fuchsia-500 text-white font-black text-[11px] flex items-center justify-center shrink-0">
                  3
                </span>
                <div>
                  <strong className="text-white block">Gere no Google Flow (9:16)</strong>
                  <span className="text-slate-300 text-[11px]">
                    No Google Flow, anexe a foto do produto, cole o prompt do BOT e selecione proporção vertical 9:16.
                  </span>
                </div>
              </div>
            </div>

            <a
              href="https://labs.google/fx/pt/tools/flow"
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-fuchsia-400/40 text-fuchsia-200 font-black text-xs flex items-center justify-center gap-1.5 shrink-0 transition"
            >
              <ExternalLink className="w-3.5 h-3.5 text-fuchsia-400" />
              <span>Abrir Google Flow</span>
            </a>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT COLUMN (5 cols): FOTOS DE REFERÊNCIA + DADOS REAIS DO PRODUTO */}
            <div className="lg:col-span-5 space-y-4">
              {/* Card 1: Fotos Reais de Referência para subir no Google Flow */}
              <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-fuchsia-300 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4" />
                    1. Imagem de Referência para o Google Flow ({availablePhotos.length})
                  </span>
                  <label className="px-2.5 py-1 rounded-lg bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-500/40 text-fuchsia-200 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition">
                    <Upload className="w-3 h-3" />
                    <span>Enviar Outra Foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleUploadCustomPhoto}
                      className="hidden"
                    />
                  </label>
                </div>

                {availablePhotos.length > 0 ? (
                  <>
                    {/* Foto Selecionada Principal em Destaque */}
                    <div className="p-3 rounded-xl bg-slate-950/90 border border-fuchsia-500/30 flex items-center gap-3">
                      <div className="w-20 h-20 rounded-xl bg-white p-1.5 shrink-0 flex items-center justify-center overflow-hidden border border-white/20">
                        <img
                          src={primaryPhotoUrl}
                          alt={productName}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <span className="px-2 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-300 text-[10px] font-black uppercase inline-block">
                          Foto Principal Selecionada (#{selectedPrimaryPhotoIdx + 1})
                        </span>
                        <p className="text-[11px] text-slate-300 leading-snug">
                          Baixe esta imagem e anexe no <strong>Google Flow</strong> junto com o prompt ao lado.
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleDownloadReferenceImage(primaryPhotoUrl, selectedPrimaryPhotoIdx)
                          }
                          disabled={downloadingImageIdx === selectedPrimaryPhotoIdx}
                          className="w-full py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {downloadingImageIdx === selectedPrimaryPhotoIdx
                              ? 'Baixando Foto...'
                              : 'Baixar Foto de Referência para o Google Flow'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Galeria de todas as fotos do anúncio */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] text-slate-400 block">
                        Clique em qualquer foto do anúncio para selecioná-la como referência:
                      </span>
                      <div className="grid grid-cols-5 gap-2">
                        {availablePhotos.slice(0, 10).map((url, idx) => {
                          const isSelected = idx === selectedPrimaryPhotoIdx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setSelectedPrimaryPhotoIdx(idx)}
                              className={`relative aspect-square rounded-xl overflow-hidden bg-slate-950 border-2 transition cursor-pointer group ${
                                isSelected
                                  ? 'border-fuchsia-400 ring-2 ring-fuchsia-500/30'
                                  : 'border-white/15 hover:border-white/40'
                              }`}
                              title={`Selecionar Foto #${idx + 1}`}
                            >
                              <img
                                src={url}
                                alt={`Foto ${idx + 1}`}
                                className="w-full h-full object-contain p-1"
                              />
                              <span
                                className={`absolute bottom-1 right-1 px-1.5 py-0.2 rounded text-[8px] font-black ${
                                  isSelected
                                    ? 'bg-fuchsia-500 text-white'
                                    : 'bg-black/75 text-slate-200'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
                    Nenhuma foto encontrada no anúncio. Clique em &ldquo;Enviar Outra Foto&rdquo; para carregar a imagem do produto.
                  </div>
                )}
              </div>

              {/* Card 2: Informações Reais do Produto injetadas automaticamente no Prompt */}
              <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Sliders className="w-4 h-4" />
                    2. Dados do Produto no Prompt (Editáveis)
                  </span>
                  <button
                    type="button"
                    onClick={handleSyncAndGeneratePrompt}
                    className="text-[10px] font-bold text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Wand2 className="w-3 h-3" />
                    <span>Restaurar do Anúncio</span>
                  </button>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 block mb-1">
                      Nome do Produto (Retirado do Título):
                    </label>
                    <input
                      type="text"
                      value={productName}
                      onChange={e => setProductName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-white font-bold text-xs focus:outline-none focus:border-fuchsia-400"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 block mb-1">
                      Principais Características Reais (Ficha Técnica):
                    </label>
                    <textarea
                      rows={2}
                      value={realCharacteristics}
                      onChange={e => setRealCharacteristics(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-white text-xs focus:outline-none focus:border-fuchsia-400"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Finalidade Real (Narração Cena 1):
                      </label>
                      <input
                        type="text"
                        value={realPurpose}
                        onChange={e => setRealPurpose(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-white text-[11px] focus:outline-none focus:border-fuchsia-400"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Utilização Prática (Cena 2):
                      </label>
                      <input
                        type="text"
                        value={productUsage}
                        onChange={e => setProductUsage(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-white text-[11px] focus:outline-none focus:border-fuchsia-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Característica em Destaque (Cena 2):
                      </label>
                      <input
                        type="text"
                        value={highlightCharacteristic}
                        onChange={e => setHighlightCharacteristic(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-white text-[11px] focus:outline-none focus:border-fuchsia-400"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-400 block mb-1">
                        Benefício Comprovado (Cena 2):
                      </label>
                      <input
                        type="text"
                        value={highlightBenefit}
                        onChange={e => setHighlightBenefit(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-white text-[11px] focus:outline-none focus:border-fuchsia-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 block mb-1">
                      Benefícios Comprovados Gerais:
                    </label>
                    <input
                      type="text"
                      value={provenBenefits}
                      onChange={e => setProvenBenefits(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-white text-[11px] focus:outline-none focus:border-fuchsia-400"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN (7 cols): PROMPT GERADO PARA O GOOGLE FLOW (COMPLETO + POR CENA) */}
            <div className="lg:col-span-7 space-y-4">
              <div
                className={`p-4 sm:p-5 rounded-2xl bg-black/50 border transition space-y-4 ${
                  promptGeneratedFlash
                    ? 'border-emerald-400 ring-2 ring-emerald-500/30'
                    : 'border-fuchsia-500/30'
                }`}
              >
                {/* Mode selector tabs: Master Prompt vs Individual 8s Scenes for Flow Scenebuilder */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setActivePromptTab('master')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                        activePromptTab === 'master'
                          ? 'bg-fuchsia-500 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Prompt Completo (Diretor 24s)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePromptTab('scenes')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
                        activePromptTab === 'scenes'
                          ? 'bg-fuchsia-500 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Prompts por Cena (3x 8s no Flow)</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={speakPreviewNarration}
                      className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-bold text-[11px] flex items-center gap-1.5 transition cursor-pointer"
                      title="Ouvir como fica a narração em português das 3 cenas"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-fuchsia-400" />
                      <span>Ouvir Narração PT-BR</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          generatedDirectorPrompt,
                          'master',
                          'Prompt Completo para Google Flow'
                        )
                      }
                      className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 transition cursor-pointer"
                    >
                      {copiedId === 'master' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedId === 'master' ? 'Prompt Copiado!' : 'Copiar Prompt Completo'}
                      </span>
                    </button>
                  </div>
                </div>

                {activePromptTab === 'master' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 bg-fuchsia-500/10 border border-fuchsia-500/25 px-3 py-2 rounded-xl">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                        <span>
                          <strong>Pronto para o Google Flow:</strong> Anexe a Foto de Referência #{selectedPrimaryPhotoIdx + 1} no Google Flow e cole o prompt abaixo.
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-fuchsia-300">
                        9:16 • 1080×1920 • Sem textos na tela
                      </span>
                    </div>

                    <textarea
                      readOnly
                      rows={20}
                      value={generatedDirectorPrompt}
                      className="w-full p-3.5 rounded-xl bg-slate-950 border border-fuchsia-500/30 text-slate-100 text-[11px] font-mono leading-relaxed focus:outline-none focus:border-fuchsia-400"
                    />

                    {/* Resumo das 3 Narrações PT-BR */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                      {googleFlowScenePrompts.map(scene => (
                        <div
                          key={scene.sceneNumber}
                          className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1"
                        >
                          <div className="flex items-center justify-between text-[10px] font-black text-fuchsia-300">
                            <span>CENA {scene.sceneNumber}</span>
                            <span className="font-mono text-slate-400">{scene.timeRange}</span>
                          </div>
                          <p className="text-[11px] text-slate-200 italic leading-snug">
                            &ldquo;{scene.narration}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/30 text-xs text-indigo-200 flex items-start gap-2">
                      <Film className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                      <span>
                        Como o Google Flow gera clipes de <strong>8 segundos por vez</strong>, você também pode copiar cada cena individualmente abaixo e juntá-las na linha do tempo (Scenebuilder) do Google Flow mantendo a mesma imagem de referência do produto:
                      </span>
                    </div>

                    <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                      {googleFlowScenePrompts.map((scene, idx) => {
                        const sceneCopyId = `scene-${scene.sceneNumber}`;
                        return (
                          <div
                            key={scene.sceneNumber}
                            className="p-3.5 rounded-2xl bg-slate-950/90 border border-white/15 space-y-2.5"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-2">
                              <div className="flex items-center gap-2.5">
                                {scene.photoUrl && (
                                  <img
                                    src={scene.photoUrl}
                                    alt={`Cena ${scene.sceneNumber}`}
                                    className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 border border-white/20 shrink-0"
                                  />
                                )}
                                <div>
                                  <span className="text-xs font-black text-white block">
                                    {scene.title}
                                  </span>
                                  <span className="text-[10px] text-fuchsia-300 block">
                                    {scene.flowTip}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {scene.photoUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDownloadReferenceImage(scene.photoUrl, idx)
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-[10px] flex items-center gap-1 transition cursor-pointer"
                                    title="Baixar foto de referência desta cena"
                                  >
                                    <Download className="w-3 h-3" />
                                    <span>Baixar Foto</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyText(
                                      scene.prompt,
                                      sceneCopyId,
                                      `Prompt da Cena ${scene.sceneNumber} (${scene.timeRange})`
                                    )
                                  }
                                  className="px-3 py-1.5 rounded-lg bg-fuchsia-500 hover:bg-fuchsia-400 text-white font-black text-[11px] flex items-center gap-1 transition cursor-pointer"
                                >
                                  {copiedId === sceneCopyId ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>
                                    {copiedId === sceneCopyId
                                      ? 'Copiado!'
                                      : `Copiar Cena ${scene.sceneNumber}`}
                                  </span>
                                </button>
                              </div>
                            </div>

                            <textarea
                              readOnly
                              rows={7}
                              value={scene.prompt}
                              className="w-full p-2.5 rounded-xl bg-black/60 border border-white/10 text-slate-200 text-[11px] font-mono leading-relaxed focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Checklist de Conformidade Publicitária Inclusa no Prompt */}
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-200">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      <strong>Regras blindadas no Prompt:</strong> Formato 9:16 (1080×1920) • Fidelidade 100% à foto de referência • Sem textos na tela • Sem marcas d&apos;água • Narração PT-BR.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

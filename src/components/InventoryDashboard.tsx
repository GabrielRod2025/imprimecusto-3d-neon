import { apiFetch } from '../lib/apiFetch';
import { configuredAdminEmail } from '../lib/firebase';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Package,
  Layers,
  AlertTriangle,
  ArrowUpRight,
  Plus,
  Minus,
  Search,
  Filter,
  TrendingUp,
  TrendingDown,
  DollarSign,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  Clock,
  RotateCcw,
  Sparkles,
  BarChart3,
  Archive,
  History,
  Store,
  Box,
  Truck,
  PlusCircle,
  HelpCircle,
  X,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Mail,
  Bell,
  Send,
  Check,
  Settings,
  AlertOctagon,
  Download,
  FileSpreadsheet,
  FileText,
  Copy,
  RefreshCw,
  Edit3
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  CartesianGrid,
} from 'recharts';
import { 
  InventoryProduct, 
  StockMovement, 
  StockMovementType, 
  InventoryNotificationSettings, 
  StockAlertLog,
  MercadoLivreListing,
  MercadoLivreConnectedAccount
} from '../types';
import { DEFAULT_INVENTORY_NOTIFICATION_SETTINGS } from '../data/defaults';
import { formatCurrency } from '../utils/calculations';
import { MercadoLivreStoreSidebar } from './MercadoLivreStoreSidebar';

interface InventoryDashboardProps {
  products: InventoryProduct[];
  setProducts: React.Dispatch<React.SetStateAction<InventoryProduct[]>>;
  stockMovements: StockMovement[];
  setStockMovements: React.Dispatch<React.SetStateAction<StockMovement[]>>;
  onSaveProductCloud?: (product: InventoryProduct) => void;
  onSaveMovementCloud?: (movement: StockMovement) => void;
  onDeleteProductCloud?: (productId: string) => void;
  onShowToast: (msg: string) => void;
  hasActivePlan?: boolean;
  onOpenSubscription?: (featureName?: string) => void;
  onGoToMercadoLivreTab?: () => void;
  currentUserEmail?: string;
}

export const InventoryDashboard: React.FC<InventoryDashboardProps> = ({
  products,
  setProducts,
  stockMovements,
  setStockMovements,
  onSaveProductCloud,
  onSaveMovementCloud,
  onDeleteProductCloud,
  onShowToast,
  hasActivePlan = true,
  onOpenSubscription,
  onGoToMercadoLivreTab,
  currentUserEmail
}) => {
  // Multi-Account Store Selection State
  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => {
    try {
      return localStorage.getItem('imprimecusto_active_ml_account') || '';
    } catch {
      return '';
    }
  });
  const [connectedAccounts, setConnectedAccounts] = useState<MercadoLivreConnectedAccount[]>([]);

  // Fetch connected Mercado Livre accounts for the sidebar
  const fetchConnectedStores = async () => {
    try {
      const res = await apiFetch('/api/integrations/mercadolivre/accounts');
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.accounts)) {
          setConnectedAccounts(json.accounts);
        }
      }
    } catch (err) {
      console.warn('Could not load ML accounts list:', err);
    }
  };

  useEffect(() => {
    fetchConnectedStores();
  }, []);

  const activeStoreAccount = useMemo(() => {
    if (selectedAccountId === 'ALL') return null;
    return connectedAccounts.find(a => String(a.accountId) === String(selectedAccountId)) || null;
  }, [connectedAccounts, selectedAccountId]);

  // Count how many stores share each SKU (for shared physical SKU indicator badge)
  const skuStoreCountMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    products.forEach(p => {
      const cleanSku = (p.sku || '').trim().toUpperCase();
      if (!cleanSku) return;
      const accId = String(p.mlAccountId || '');
      if (!map.has(cleanSku)) map.set(cleanSku, new Set());
      map.get(cleanSku)!.add(accId);
    });
    const counts: Record<string, number> = {};
    map.forEach((set, sku) => {
      counts[sku] = set.size;
    });
    return counts;
  }, [products]);

  // Product counts per connected account for the sidebar badge
  const productCountsByAccount = useMemo(() => {
    const counts: Record<string, number> = {};
    products.forEach(p => {
      const accId = String(p.mlAccountId || '');
      counts[accId] = (counts[accId] || 0) + 1;
    });
    return counts;
  }, [products]);

  // Isolated catalog for the currently selected Mercado Livre store
  const storeIsolatedProducts = useMemo(() => {
    if (selectedAccountId === 'ALL') return products;
    return products.filter(
      p => String(p.mlAccountId || '') === String(selectedAccountId)
    );
  }, [products, selectedAccountId]);

  // Filters and search states
  const [searchQuery, setSearchQuery] = useState('');
  const [stockStatusFilter, setStockStatusFilter] = useState<'all' | 'low_stock' | 'out_of_stock' | 'normal'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'stock_asc' | 'stock_desc' | 'sales' | 'value' | 'name'>('stock_asc');

  // Modal states for Quick Actions
  const [quickAdjustProduct, setQuickAdjustProduct] = useState<InventoryProduct | null>(null);
  const [adjustType, setAdjustType] = useState<StockMovementType>('entry_production');
  const [adjustQty, setAdjustQty] = useState<number>(1);
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustOrderMl, setAdjustOrderMl] = useState<string>('');

  // Modal for New Product
  const [isNewProductModalOpen, setIsNewProductModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newMlbId, setNewMlbId] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newVariation, setNewVariation] = useState('');
  const [newCurrentStock, setNewCurrentStock] = useState<number>(10);
  const [newMinStock, setNewMinStock] = useState<number>(5);
  const [newUnitCost, setNewUnitCost] = useState<number>(12.0);
  const [newMlSalePrice, setNewMlSalePrice] = useState<number>(49.90);
  const [newCategory, setNewCategory] = useState('Decoração & Utilidades');
  const [newNotes, setNewNotes] = useState('');

  // Modal & Form State for Editing Product (with all equivalent Mercado Livre fields)
  const [editingProduct, setEditingProduct] = useState<InventoryProduct | null>(null);
  const [editForm, setEditForm] = useState<Partial<InventoryProduct>>({});
  const [editActiveTab, setEditActiveTab] = useState<'general' | 'pricing_stock' | 'tech_specs' | 'shipping_warranty'>('general');

  // Handle open edit product modal
  const handleOpenEditProduct = (prod: InventoryProduct) => {
    setEditingProduct(prod);
    setEditForm({
      title: prod.title || '',
      mlbId: prod.mlbId || '',
      sku: prod.sku || '',
      thumbnail: prod.thumbnail || '',
      permalink: prod.permalink || '',
      variation: prod.variation || '',
      currentStock: prod.currentStock ?? 0,
      minStockAlert: prod.minStockAlert ?? 2,
      reservedStock: prod.reservedStock ?? 0,
      unitCostR$: prod.unitCostR$ ?? 0,
      mlSalePriceR$: prod.mlSalePriceR$ ?? 0,
      listingType: prod.listingType || 'classico',
      sales30Days: prod.sales30Days ?? 0,
      status: prod.status || 'active',
      category: prod.category || '',
      notes: prod.notes || '',
      condition: prod.condition || 'new',
      freeShipping: Boolean(prod.freeShipping),
      description: prod.description || '',
      brand: prod.brand || 'ImprimeCusto 3D',
      model: prod.model || prod.title || '',
      material: prod.material || 'PLA Premium',
      manufacturingLeadDays: prod.manufacturingLeadDays ?? 0,
      warrantyType: prod.warrantyType || 'Garantia do vendedor',
      warrantyTime: prod.warrantyTime || '30 dias',
      dimensions: prod.dimensions || '',
      weightGrams: prod.weightGrams ?? 150,
      gtin: prod.gtin || '',
    });
    setEditActiveTab('general');
  };

  // Handle save edited product
  const handleSaveEditedProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (!editForm.title?.trim() || !editForm.sku?.trim()) {
      onShowToast('Título e SKU são campos obrigatórios.');
      return;
    }

    const cleanSku = (editForm.sku || '').trim().toUpperCase();
    const newPhysicalStock = Number(editForm.currentStock) || 0;

    const updated: InventoryProduct = {
      ...editingProduct,
      ...editForm,
      title: (editForm.title || '').trim(),
      sku: (editForm.sku || '').trim(),
      mlbId: editForm.mlbId?.trim() || undefined,
      currentStock: newPhysicalStock,
      minStockAlert: Number(editForm.minStockAlert) || 2,
      reservedStock: Number(editForm.reservedStock) || 0,
      unitCostR$: Number(editForm.unitCostR$) || 0,
      mlSalePriceR$: Number(editForm.mlSalePriceR$) || 0,
      manufacturingLeadDays: Number(editForm.manufacturingLeadDays) || 0,
      weightGrams: editForm.weightGrams ? Number(editForm.weightGrams) : undefined,
      freeShipping: Boolean(editForm.freeShipping),
      updatedAt: new Date().toISOString()
    };

    // Synchronize physical stock across all stores sharing the same SKU
    setProducts(prev =>
      prev.map(p => {
        if (p.id === updated.id) return updated;
        if ((p.sku || '').trim().toUpperCase() === cleanSku) {
          const syncedSibling = { ...p, currentStock: newPhysicalStock, updatedAt: new Date().toISOString() };
          onSaveProductCloud?.(syncedSibling);
          return syncedSibling;
        }
        return p;
      })
    );
    onSaveProductCloud?.(updated);
    setEditingProduct(null);
    onShowToast(`Produto "${updated.title}" atualizado (estoque físico sincronizado para o SKU ${updated.sku})!`);
  };

  // Modal & Data states for Mercado Livre Catalog & Stock Export
  const [isExportMlModalOpen, setIsExportMlModalOpen] = useState(false);
  const [mlListings, setMlListings] = useState<MercadoLivreListing[]>([]);
  const [mlAccountInfo, setMlAccountInfo] = useState<{ nickname?: string; id?: any; siteId?: string } | null>(null);
  const [loadingMlExport, setLoadingMlExport] = useState(false);
  const [exportSearchTerm, setExportSearchTerm] = useState('');
  const [exportStatusFilter, setExportStatusFilter] = useState<'all' | 'active' | 'paused' | 'critical'>('all');
  const [copiedToClipboard, setCopiedToClipboard] = useState(false);
  const [isSyncingWithInventory, setIsSyncingWithInventory] = useState(false);
  const syncInFlightRef = React.useRef<Set<string>>(new Set());

  // Fetch ML products and stock from backend for the active store
  const fetchMercadoLivreListings = async (overrideAccountId?: string) => {
    setLoadingMlExport(true);
    const targetAcc = overrideAccountId || (selectedAccountId === 'ALL' ? '' : selectedAccountId);
    try {
      const res = await apiFetch(`/api/admin/mercadolivre/dashboard?accountId=${encodeURIComponent(targetAcc)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setMlListings(json.data.listings || []);
        setMlAccountInfo(json.data.account || null);
      } else {
        const resExp = await apiFetch(`/api/integrations/mercadolivre/export?format=json&accountId=${encodeURIComponent(targetAcc)}`);
        const jsonExp = await resExp.json();
        if (jsonExp.success && jsonExp.listings) {
          setMlListings(jsonExp.listings);
          setMlAccountInfo({ nickname: jsonExp.account, id: jsonExp.accountId });
        }
      }
    } catch (err: any) {
      console.error('Error fetching ML products for export:', err);
      onShowToast('Aviso: Não foi possível carregar os produtos do Mercado Livre.');
    } finally {
      setLoadingMlExport(false);
    }
  };

  // Export CSV Handler
  const handleExportMlCsv = () => {
    if (!mlListings || mlListings.length === 0) {
      onShowToast('Nenhum produto do Mercado Livre carregado para exportar.');
      return;
    }

    const headers = [
      'ID_MLB',
      'Titulo',
      'SKU',
      'Estoque_Disponivel',
      'Preco_Venda_BRL',
      'Vendas_Totais',
      'Status',
      'Tipo_Anuncio',
      'Frete_Gratis',
      'Categoria',
      'Link_Anuncio'
    ];

    const escapeCsv = (str: any) => {
      if (str === null || str === undefined) return '""';
      const s = String(str).replace(/"/g, '""');
      return `"${s}"`;
    };

    const rows = mlListings.map(item => [
      escapeCsv(item.id),
      escapeCsv(item.title),
      escapeCsv(item.sku || `ML-${item.id.replace('MLB', '')}`),
      item.availableQuantity ?? 0,
      Number(item.price || 0).toFixed(2),
      item.soldQuantity ?? 0,
      escapeCsv(item.status === 'active' ? 'Ativo' : item.status === 'paused' ? 'Pausado' : item.status),
      escapeCsv(item.listingTypeLabel || item.listingTypeId || 'Clássico'),
      item.freeShipping ? 'Sim' : 'Não',
      escapeCsv(item.categoryName || item.categoryId || 'Geral'),
      escapeCsv(item.permalink || '')
    ]);

    const csvContent = '\uFEFF' + [headers.join(';'), ...rows.map(r => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    link.href = url;
    link.setAttribute('download', `mercadolivre_produtos_estoque_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onShowToast(`Planilha CSV com ${mlListings.length} produtos e estoques exportada com sucesso!`);
  };

  // Export JSON Handler
  const handleExportMlJson = () => {
    if (!mlListings || mlListings.length === 0) {
      onShowToast('Nenhum produto do Mercado Livre carregado para exportar.');
      return;
    }
    const dateStr = new Date().toISOString().split('T')[0];
    const dataObj = {
      exportedAt: new Date().toISOString(),
      account: mlAccountInfo?.nickname || 'Mercado Livre',
      totalItems: mlListings.length,
      totalStockUnits: mlListings.reduce((acc, i) => acc + (i.availableQuantity || 0), 0),
      items: mlListings
    };
    const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `mercadolivre_catalogo_estoque_${dateStr}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onShowToast(`Arquivo JSON de produtos e estoques baixado com sucesso!`);
  };

  // Copy to Clipboard (TSV / Excel format)
  const handleCopyMlToClipboard = () => {
    if (!mlListings || mlListings.length === 0) return;
    const headerRow = ['ID MLB', 'Título', 'Estoque', 'Preço (R$)', 'Vendas', 'Status', 'Link'].join('\t');
    const dataRows = mlListings.map(item => [
      item.id,
      item.title,
      item.availableQuantity,
      (item.price || 0).toFixed(2),
      item.soldQuantity,
      item.status === 'active' ? 'Ativo' : 'Pausado',
      item.permalink || ''
    ].join('\t'));
    const fullText = [headerRow, ...dataRows].join('\n');
    navigator.clipboard.writeText(fullText);
    setCopiedToClipboard(true);
    setTimeout(() => setCopiedToClipboard(false), 2500);
    onShowToast('Lista de produtos e estoques copiada para a área de transferência!');
  };

  // Sync / Import ML products and stock to system Inventory (isolated per store, deterministic IDs to prevent duplicates)
  const handleSyncMlToInventory = () => {
    if (!mlListings || mlListings.length === 0) {
      onShowToast('Nenhum produto para sincronizar.');
      return;
    }

    const targetAccountId = String(
      mlAccountInfo?.id || (selectedAccountId === 'ALL' ? connectedAccounts[0]?.accountId || '' : selectedAccountId)
    );
    if (!targetAccountId) {
      onShowToast('Nenhuma loja do Mercado Livre selecionada ou conectada.');
      return;
    }
    const targetNickname = mlAccountInfo?.nickname || activeStoreAccount?.nickname || `Loja #${targetAccountId}`;

    setIsSyncingWithInventory(true);
    let updatedCount = 0;
    let addedCount = 0;

    setProducts(prevProducts => {
      const currentMap = new Map<string, InventoryProduct>();
      const skuPhysicalStockMap = new Map<string, number>();
      prevProducts.forEach(p => {
        const pAcc = String(p.mlAccountId || '');
        if (p.mlbId && pAcc === targetAccountId) {
          currentMap.set(p.mlbId.toUpperCase().trim(), p);
        }
        if (p.sku) {
          skuPhysicalStockMap.set(p.sku.trim().toUpperCase(), p.currentStock);
        }
      });

      const nextList: InventoryProduct[] = [...prevProducts];

      mlListings.forEach((item, itemIdx) => {
        const mlbKey = item.id.toUpperCase().trim();
        const existing = currentMap.get(mlbKey);
        const itemSku = (item.sku || `3D-PECA-${String(itemIdx + 1).padStart(3, '0')}`).trim();
        const sharedPhysicalStock = skuPhysicalStockMap.get(itemSku.toUpperCase());

        const brandAttr = item.attributes?.find(a => a.id === 'BRAND')?.valueName || 'ImprimeCusto 3D';
        const modelAttr = item.attributes?.find(a => a.id === 'MODEL')?.valueName || item.title;
        const matAttr = item.attributes?.find(a => a.id === 'MATERIAL')?.valueName || 'PLA Premium';
        const gtinAttr = item.attributes?.find(a => a.id === 'GTIN')?.valueName || '';
        const heightAttr = item.attributes?.find(a => a.id === 'HEIGHT')?.valueName;
        const widthAttr = item.attributes?.find(a => a.id === 'WIDTH')?.valueName;
        const dimStr = heightAttr ? `${heightAttr} x ${widthAttr || '12 cm'}` : '';

        if (existing) {
          const idx = nextList.findIndex(p => p.id === existing.id);
          if (idx !== -1) {
            nextList[idx] = {
              ...nextList[idx],
              mlAccountId: targetAccountId,
              mlAccountNickname: targetNickname,
              currentStock: sharedPhysicalStock ?? item.availableQuantity ?? nextList[idx].currentStock,
              mlSalePriceR$: item.price || nextList[idx].mlSalePriceR$,
              title: item.title || nextList[idx].title,
              thumbnail: item.thumbnail || nextList[idx].thumbnail,
              permalink: item.permalink || nextList[idx].permalink,
              condition: item.condition || nextList[idx].condition || 'new',
              freeShipping: item.freeShipping !== undefined ? item.freeShipping : nextList[idx].freeShipping,
              description: item.description || nextList[idx].description || '',
              brand: brandAttr || nextList[idx].brand,
              model: modelAttr || nextList[idx].model,
              material: matAttr || nextList[idx].material,
              gtin: gtinAttr || nextList[idx].gtin,
              dimensions: dimStr || nextList[idx].dimensions,
              updatedAt: new Date().toISOString()
            };
            onSaveProductCloud?.(nextList[idx]);
            updatedCount++;
          }
        } else {
          const deterministicId = `prod-ml-${targetAccountId}-${mlbKey}`;
          const newProd: InventoryProduct = {
            id: deterministicId,
            title: item.title,
            mlbId: item.id,
            sku: itemSku,
            mlAccountId: targetAccountId,
            mlAccountNickname: targetNickname,
            thumbnail: item.thumbnail,
            permalink: item.permalink,
            currentStock: sharedPhysicalStock !== undefined ? sharedPhysicalStock : (item.availableQuantity || 0),
            minStockAlert: Math.max(2, Math.floor((item.availableQuantity || 0) * 0.2)),
            reservedStock: 0,
            unitCostR$: Math.round((item.price * 0.35) * 100) / 100,
            mlSalePriceR$: item.price,
            listingType: item.listingTypeId?.includes('gold_pro') ? 'premium' : 'classico',
            sales30Days: item.soldQuantity || 0,
            status: item.status === 'active' ? 'active' : 'paused',
            category: item.categoryName || 'Mercado Livre 3D',
            condition: item.condition || 'new',
            freeShipping: Boolean(item.freeShipping),
            description: item.description || '',
            brand: brandAttr,
            model: modelAttr,
            material: matAttr,
            gtin: gtinAttr,
            dimensions: dimStr,
            weightGrams: 150,
            manufacturingLeadDays: 0,
            warrantyType: 'Garantia do vendedor',
            warrantyTime: '30 dias',
            notes: `Cadastrado da conta Mercado Livre ${targetNickname} (estoque físico unificado por SKU).`,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          nextList.push(newProd);
          currentMap.set(mlbKey, newProd);
          onSaveProductCloud?.(newProd);
          addedCount++;
        }
      });

      return nextList;
    });

    setIsSyncingWithInventory(false);
    onShowToast(`Sincronização concluída na loja ${targetNickname}: ${updatedCount} atualizados e ${addedCount} novos cadastrados.`);
  };

  // Quick 1-Click Import and Register All Products from the Active Mercado Livre Store (race-safe & isolated)
  const handleQuickRegisterAllFromMercadoLivre = async (overrideAccountId?: string | React.MouseEvent, silent = false) => {
    const cleanOverride = typeof overrideAccountId === 'string' ? overrideAccountId : undefined;
    const targetAccId =
      cleanOverride || (selectedAccountId === 'ALL' ? connectedAccounts[0]?.accountId || '' : selectedAccountId);

    if (!targetAccId) {
      if (!silent) onShowToast('Nenhuma loja do Mercado Livre selecionada para importar.');
      return;
    }

    if (syncInFlightRef.current.has(targetAccId)) {
      return;
    }

    syncInFlightRef.current.add(targetAccId);
    setIsSyncingWithInventory(true);
    if (!silent) {
      onShowToast('Carregando anúncios da loja selecionada do Mercado Livre para cadastro no Estoque...');
    }
    try {
      const res = await apiFetch(`/api/admin/mercadolivre/dashboard?accountId=${encodeURIComponent(targetAccId)}`);
      const json = await res.json();
      // Strict store isolation: never fall back to mlListings from another store
      const itemsToRegister: MercadoLivreListing[] =
        json.success && Array.isArray(json.data?.listings) ? json.data.listings : [];
      const storeAcc = json.data?.account || null;
      const resolvedAccId = String(storeAcc?.id || targetAccId);
      const resolvedNickname = storeAcc?.nickname || activeStoreAccount?.nickname || `Loja #${resolvedAccId}`;

      if (itemsToRegister.length === 0) {
        if (!silent) {
          onShowToast(
            json.data?.syncWarning ||
              'Nenhum anúncio disponível para importação nesta conta do Mercado Livre.'
          );
        }
        return;
      }

      setMlListings(itemsToRegister);
      setMlAccountInfo(storeAcc);

      let updatedCount = 0;
      let addedCount = 0;

      setProducts(prevProducts => {
        const currentMap = new Map<string, InventoryProduct>();
        const skuPhysicalStockMap = new Map<string, number>();
        prevProducts.forEach(p => {
          const pAcc = String(p.mlAccountId || '');
          if (p.mlbId && pAcc === resolvedAccId) {
            currentMap.set(p.mlbId.toUpperCase().trim(), p);
          }
          if (p.sku) {
            skuPhysicalStockMap.set(p.sku.trim().toUpperCase(), p.currentStock);
          }
        });

        const nextList: InventoryProduct[] = [...prevProducts];

        itemsToRegister.forEach((item, itemIdx) => {
          const mlbKey = item.id.toUpperCase().trim();
          const existing = currentMap.get(mlbKey);
          const itemSku = (item.sku || `3D-PECA-${String(itemIdx + 1).padStart(3, '0')}`).trim();
          const sharedPhysicalStock = skuPhysicalStockMap.get(itemSku.toUpperCase());

          const brandAttr = item.attributes?.find(a => a.id === 'BRAND')?.valueName || 'ImprimeCusto 3D';
          const modelAttr = item.attributes?.find(a => a.id === 'MODEL')?.valueName || item.title;
          const matAttr = item.attributes?.find(a => a.id === 'MATERIAL')?.valueName || 'PLA Premium';
          const gtinAttr = item.attributes?.find(a => a.id === 'GTIN')?.valueName || '';
          const heightAttr = item.attributes?.find(a => a.id === 'HEIGHT')?.valueName;
          const widthAttr = item.attributes?.find(a => a.id === 'WIDTH')?.valueName;
          const dimStr = heightAttr ? `${heightAttr} x ${widthAttr || '12 cm'}` : '';

          if (existing) {
            const idx = nextList.findIndex(p => p.id === existing.id);
            if (idx !== -1) {
              nextList[idx] = {
                ...nextList[idx],
                mlAccountId: resolvedAccId,
                mlAccountNickname: resolvedNickname,
                currentStock: sharedPhysicalStock ?? item.availableQuantity ?? nextList[idx].currentStock,
                mlSalePriceR$: item.price || nextList[idx].mlSalePriceR$,
                title: item.title || nextList[idx].title,
                thumbnail: item.thumbnail || nextList[idx].thumbnail,
                permalink: item.permalink || nextList[idx].permalink,
                condition: item.condition || nextList[idx].condition || 'new',
                freeShipping: item.freeShipping !== undefined ? item.freeShipping : nextList[idx].freeShipping,
                description: item.description || nextList[idx].description || '',
                brand: brandAttr || nextList[idx].brand,
                model: modelAttr || nextList[idx].model,
                material: matAttr || nextList[idx].material,
                gtin: gtinAttr || nextList[idx].gtin,
                dimensions: dimStr || nextList[idx].dimensions,
                updatedAt: new Date().toISOString()
              };
              onSaveProductCloud?.(nextList[idx]);
              updatedCount++;
            }
          } else {
            const deterministicId = `prod-ml-${resolvedAccId}-${mlbKey}`;
            const newProd: InventoryProduct = {
              id: deterministicId,
              title: item.title,
              mlbId: item.id,
              sku: itemSku,
              mlAccountId: resolvedAccId,
              mlAccountNickname: resolvedNickname,
              thumbnail: item.thumbnail,
              permalink: item.permalink,
              currentStock: sharedPhysicalStock !== undefined ? sharedPhysicalStock : (item.availableQuantity || 0),
              minStockAlert: Math.max(2, Math.floor((item.availableQuantity || 0) * 0.2)),
              reservedStock: 0,
              unitCostR$: Math.round((item.price * 0.35) * 100) / 100,
              mlSalePriceR$: item.price,
              listingType: item.listingTypeId?.includes('gold_pro') ? 'premium' : 'classico',
              sales30Days: item.soldQuantity || 0,
              status: item.status === 'active' ? 'active' : 'paused',
              category: item.categoryName || 'Mercado Livre 3D',
              condition: item.condition || 'new',
              freeShipping: Boolean(item.freeShipping),
              description: item.description || '',
              brand: brandAttr,
              model: modelAttr,
              material: matAttr,
              gtin: gtinAttr,
              dimensions: dimStr,
              weightGrams: 150,
              manufacturingLeadDays: 0,
              warrantyType: 'Garantia do vendedor',
              warrantyTime: '30 dias',
              notes: `Cadastrado e exportado diretamente da loja ${resolvedNickname} no Mercado Livre.`,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            };
            nextList.push(newProd);
            currentMap.set(mlbKey, newProd);
            onSaveProductCloud?.(newProd);
            addedCount++;
          }
        });

        return nextList;
      });

      if (!silent || addedCount > 0) {
        onShowToast(`Catálogo da loja ${resolvedNickname} sincronizado: ${addedCount} novos e ${updatedCount} atualizados.`);
      }
    } catch (err: any) {
      console.error(err);
      if (!silent) {
        onShowToast(`Erro ao cadastrar produtos: ${err.message}`);
      }
    } finally {
      syncInFlightRef.current.delete(targetAccId);
      setIsSyncingWithInventory(false);
    }
  };

  // Auto-populate isolated store catalog only when account is genuinely connected and not already syncing
  useEffect(() => {
    if (!selectedAccountId || selectedAccountId === 'ALL') return;
    const acc = connectedAccounts.find(a => String(a.accountId) === String(selectedAccountId));
    if (!acc || acc.status !== 'connected') return;
    const hasItemsForStore = products.some(
      p => String(p.mlAccountId || '') === String(selectedAccountId)
    );
    if (!hasItemsForStore && !syncInFlightRef.current.has(selectedAccountId)) {
      handleQuickRegisterAllFromMercadoLivre(selectedAccountId, true);
    }
  }, [selectedAccountId, connectedAccounts]);

  // Sub-tabs: Products, History, Notifications Settings
  const [activeSubTab, setActiveSubTab] = useState<'products' | 'history' | 'notifications'>('products');

  // Email Notification Settings
  const [notificationSettings, setNotificationSettings] = useState<InventoryNotificationSettings>(() => {
    try {
      const saved = localStorage.getItem('imprimecusto_inventory_notification_settings');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn(e);
    }
    return {
      ...DEFAULT_INVENTORY_NOTIFICATION_SETTINGS,
      notificationEmail: currentUserEmail || DEFAULT_INVENTORY_NOTIFICATION_SETTINGS.notificationEmail
    };
  });

  const [emailInput, setEmailInput] = useState(notificationSettings.notificationEmail);
  const [isSendingAlert, setIsSendingAlert] = useState(false);

  // Stock alert history log
  const [alertLogs, setAlertLogs] = useState<StockAlertLog[]>(() => {
    try {
      const saved = localStorage.getItem('imprimecusto_inventory_alert_logs');
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn(e);
    }
    return [];
  });

  // Persist notification settings to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem('imprimecusto_inventory_notification_settings', JSON.stringify(notificationSettings));
    } catch (e) {
      console.warn(e);
    }
  }, [notificationSettings]);

  // Persist alert logs to LocalStorage
  useEffect(() => {
    try {
      localStorage.setItem('imprimecusto_inventory_alert_logs', JSON.stringify(alertLogs));
    } catch (e) {
      console.warn(e);
    }
  }, [alertLogs]);

  // Function to trigger an alert when a product reaches critical stock level
  const triggerCriticalStockAlert = async ({
    product,
    newStock,
    previousStock,
    isTest = false
  }: {
    product: InventoryProduct;
    newStock: number;
    previousStock?: number;
    isTest?: boolean;
  }) => {
    const isCritical = newStock <= product.minStockAlert;
    const isZero = newStock <= 0;

    // Se não for teste manual, só dispara se estiver no nível crítico
    if (!isTest && !isCritical) {
      return;
    }

    // Se as notificações estiverem desativadas e não for um teste manual
    if (!isTest && !notificationSettings.emailNotificationsEnabled) {
      return;
    }

    // Se estiver desativado alerta de baixo estoque específico e não for zerado
    if (!isTest && !isZero && !notificationSettings.alertOnLowStock) {
      return;
    }

    // Se estiver desativado alerta de esgotado e for zerado
    if (!isTest && isZero && !notificationSettings.alertOnOutOfStock) {
      return;
    }

    const targetEmail = (notificationSettings.notificationEmail || currentUserEmail || configuredAdminEmail).trim();
    if (!targetEmail) {
      onShowToast('⚠️ Configure um e-mail de notificação nas configurações do estoque.');
      return;
    }

    setIsSendingAlert(true);
    try {
      const res = await apiFetch('/api/inventory/send-alert-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: targetEmail,
          product,
          newStock,
          previousStock: previousStock ?? product.currentStock,
          reason: isTest ? 'test_alert' : isZero ? 'out_of_stock' : 'critical_stock_reached',
        })
      });

      const data = await res.json();

      const newLog: StockAlertLog = {
        id: `alert-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        productId: product.id,
        productSku: product.sku,
        productTitle: product.title,
        stockLevel: newStock,
        minStockAlert: product.minStockAlert,
        recipientEmail: targetEmail,
        status: res.ok && data.success ? 'sent' : 'failed',
        message: data.message || (res.ok ? 'Alerta disparado com sucesso' : 'Falha no envio'),
        timestamp: new Date().toISOString()
      };

      setAlertLogs(prev => [newLog, ...prev.slice(0, 49)]);

      if (isTest) {
        onShowToast(`📧 E-mail de teste de alerta enviado com sucesso para ${targetEmail}!`);
      } else if (isZero) {
        onShowToast(`🚨 ALERTA CRÍTICO: Produto "${product.sku}" ESGOTOU! E-mail de reposição enviado para ${targetEmail}.`);
      } else {
        onShowToast(`⚠️ ALERTA: Produto "${product.sku}" atingiu nível crítico (${newStock}/${product.minStockAlert} un). E-mail enviado para ${targetEmail}.`);
      }
    } catch (err: any) {
      console.error('Erro ao disparar alerta de e-mail:', err);
      onShowToast(`⚠️ Erro ao disparar alerta por e-mail para ${targetEmail}.`);
    } finally {
      setIsSendingAlert(false);
    }
  };

  // Categories list (isolated by selected store)
  const categories = useMemo(() => {
    const set = new Set<string>();
    storeIsolatedProducts.forEach(p => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [storeIsolatedProducts]);

  // Calculations for Metrics Dashboard (isolated by selected store)
  const metrics = useMemo(() => {
    const totalItems = storeIsolatedProducts.length;
    const totalUnitsInStock = storeIsolatedProducts.reduce((acc, p) => acc + Math.max(0, p.currentStock), 0);
    const lowStockItems = storeIsolatedProducts.filter(p => p.currentStock > 0 && p.currentStock <= p.minStockAlert);
    const outOfStockItems = storeIsolatedProducts.filter(p => p.currentStock <= 0);
    
    // Total value at cost vs potential ML sales revenue
    const totalCostValue = storeIsolatedProducts.reduce((acc, p) => acc + (p.currentStock * p.unitCostR$), 0);
    const totalRetailValue = storeIsolatedProducts.reduce((acc, p) => acc + (p.currentStock * p.mlSalePriceR$), 0);
    const potentialGrossMargin = totalRetailValue > 0 ? ((totalRetailValue - totalCostValue) / totalRetailValue) * 100 : 0;

    return {
      totalItems,
      totalUnitsInStock,
      lowStockCount: lowStockItems.length,
      outOfStockCount: outOfStockItems.length,
      totalCostValue,
      totalRetailValue,
      potentialGrossMargin
    };
  }, [storeIsolatedProducts]);

  // Chart states & view filter (all vs critical)
  const [chartViewMode, setChartViewMode] = useState<'all' | 'critical'>('all');
  const [isChartCollapsed, setIsChartCollapsed] = useState(false);

  // Formatted data for Recharts Bar Chart highlighting critical stock levels
  const chartData = useMemo(() => {
    let list = [...storeIsolatedProducts];
    if (chartViewMode === 'critical') {
      list = list.filter(p => p.currentStock <= p.minStockAlert);
    }

    return list.map(p => {
      const isOutOfStock = p.currentStock <= 0;
      const isLowStock = p.currentStock > 0 && p.currentStock <= p.minStockAlert;

      let statusText = 'Normal / Seguro';
      let statusColor = '#6366f1'; // Indigo-500
      let badgeBg = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';

      if (isOutOfStock) {
        statusText = 'Esgotado (0 un)';
        statusColor = '#ef4444'; // Red-500
        badgeBg = 'bg-rose-500/20 text-rose-300 border-rose-500/30';
      } else if (isLowStock) {
        statusText = 'Estoque Crítico (≤ Mínimo)';
        statusColor = '#f59e0b'; // Amber-500
        badgeBg = 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      }

      return {
        id: p.id,
        rawProduct: p,
        sku: p.sku,
        title: p.title,
        shortTitle: p.title.length > 20 ? p.title.slice(0, 18) + '...' : p.title,
        mlbId: p.mlbId,
        currentStock: Math.max(0, p.currentStock),
        minStockAlert: p.minStockAlert,
        unitCostR$: p.unitCostR$,
        mlSalePriceR$: p.mlSalePriceR$,
        isOutOfStock,
        isLowStock,
        isCritical: isOutOfStock || isLowStock,
        statusText,
        statusColor,
        badgeBg,
      };
    });
  }, [storeIsolatedProducts, chartViewMode]);

  // Filtered & Sorted Products (isolated by selected store)
  const filteredProducts = useMemo(() => {
    return storeIsolatedProducts
      .filter(p => {
        // Query search
        const q = searchQuery.toLowerCase().trim();
        const matchesQuery = !q || 
          p.title.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.mlbId && p.mlbId.toLowerCase().includes(q)) ||
          (p.variation && p.variation.toLowerCase().includes(q));

        if (!matchesQuery) return false;

        // Stock filter
        if (stockStatusFilter === 'low_stock' && !(p.currentStock > 0 && p.currentStock <= p.minStockAlert)) {
          return false;
        }
        if (stockStatusFilter === 'out_of_stock' && p.currentStock > 0) {
          return false;
        }
        if (stockStatusFilter === 'normal' && p.currentStock <= p.minStockAlert) {
          return false;
        }

        // Category filter
        if (categoryFilter !== 'all' && p.category !== categoryFilter) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'stock_asc') return a.currentStock - b.currentStock;
        if (sortBy === 'stock_desc') return b.currentStock - a.currentStock;
        if (sortBy === 'sales') return (b.sales30Days || 0) - (a.sales30Days || 0);
        if (sortBy === 'value') return (b.currentStock * b.mlSalePriceR$) - (a.currentStock * a.mlSalePriceR$);
        return a.title.localeCompare(b.title);
      });
  }, [storeIsolatedProducts, searchQuery, stockStatusFilter, categoryFilter, sortBy]);

  // Handler for Quick Stock Increment / Decrement (deducts/syncs physical stock across all stores sharing the SKU)
  const handleQuickDelta = (product: InventoryProduct, delta: number) => {
    const prev = product.currentStock;
    const next = Math.max(0, prev + delta);
    if (prev === next) return;

    const normalizedSku = product.sku.trim().toUpperCase();
    const nowIso = new Date().toISOString();

    const updated: InventoryProduct = {
      ...product,
      currentStock: next,
      updatedAt: nowIso
    };

    const syncedProducts: InventoryProduct[] = [];
    setProducts(current => current.map(p => {
      if (p.id === product.id) {
        syncedProducts.push(updated);
        return updated;
      }
      if (p.sku.trim().toUpperCase() === normalizedSku) {
        const skuUpdated = { ...p, currentStock: next, updatedAt: nowIso };
        syncedProducts.push(skuUpdated);
        return skuUpdated;
      }
      return p;
    }));

    if (onSaveProductCloud) {
      syncedProducts.forEach(sp => onSaveProductCloud(sp));
    }

    const storeNickname = product.mlAccountNickname || activeStoreAccount?.nickname || 'Loja';

    // Create movement
    const movement: StockMovement = {
      id: `mov-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      productId: product.id,
      sku: product.sku,
      mlAccountId: product.mlAccountId || selectedAccountId,
      mlAccountNickname: storeNickname,
      type: delta > 0 ? 'entry_production' : 'sale_ml',
      quantity: delta,
      previousStock: prev,
      newStock: next,
      reason: delta > 0
        ? `Ajuste Rápido [${storeNickname}]: Produção/Entrada (+1)`
        : `Ajuste Rápido [${storeNickname}]: Baixa/Venda (-1)`,
      createdAt: nowIso
    };

    setStockMovements(curr => [movement, ...curr]);
    if (onSaveMovementCloud) onSaveMovementCloud(movement);

    // Dispara alerta se a quantidade foi reduzida e atingiu o nível crítico
    if (delta < 0 && next <= product.minStockAlert) {
      triggerCriticalStockAlert({
        product: updated,
        newStock: next,
        previousStock: prev
      });
    }

    const sharedStoresCount = skuStoreCountMap[normalizedSku] || 1;
    onShowToast(
      sharedStoresCount > 1
        ? `Estoque físico de "${product.sku}" atualizado para ${next} un. (sincronizado em ${sharedStoresCount} lojas ML)`
        : `Estoque de "${product.sku}" atualizado para ${next} un.`
    );
  };

  // Open modal for detailed adjustment
  const handleOpenAdjustModal = (product: InventoryProduct, defaultType: StockMovementType = 'entry_production') => {
    setQuickAdjustProduct(product);
    setAdjustType(defaultType);
    setAdjustQty(defaultType === 'entry_production' ? 5 : 1);
    setAdjustReason(
      defaultType === 'entry_production' 
        ? 'Lote impresso e pronto para envio' 
        : defaultType === 'sale_ml'
        ? 'Venda confirmada no Mercado Livre'
        : 'Ajuste físico no ateliê'
    );
    setAdjustOrderMl('');
  };

  // Submit Detailed Stock Movement (syncs physical stock across all stores sharing the SKU)
  const handleSaveAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAdjustProduct) return;

    const qty = Math.abs(Number(adjustQty)) || 1;
    const isEntry = adjustType === 'entry_production' || (adjustType === 'manual_adjustment' && adjustQty > 0);
    const delta = isEntry ? qty : -qty;

    const prev = quickAdjustProduct.currentStock;
    const next = Math.max(0, prev + delta);
    const normalizedSku = quickAdjustProduct.sku.trim().toUpperCase();
    const nowIso = new Date().toISOString();

    const updatedProduct: InventoryProduct = {
      ...quickAdjustProduct,
      currentStock: next,
      updatedAt: nowIso
    };

    const syncedProducts: InventoryProduct[] = [];
    setProducts(current => current.map(p => {
      if (p.id === quickAdjustProduct.id) {
        syncedProducts.push(updatedProduct);
        return updatedProduct;
      }
      if (p.sku.trim().toUpperCase() === normalizedSku) {
        const skuUpdated = { ...p, currentStock: next, updatedAt: nowIso };
        syncedProducts.push(skuUpdated);
        return skuUpdated;
      }
      return p;
    }));

    if (onSaveProductCloud) {
      syncedProducts.forEach(sp => onSaveProductCloud(sp));
    }

    // Estimate ML fee and profit if it is an ML sale
    let mlFee: number | undefined;
    let netProfit: number | undefined;
    if (adjustType === 'sale_ml') {
      const saleP = quickAdjustProduct.mlSalePriceR$ * qty;
      const rate = quickAdjustProduct.listingType === 'premium' ? 0.19 : 0.14;
      const fixed = quickAdjustProduct.mlSalePriceR$ < 79 ? 6.00 * qty : 19.50 * qty;
      mlFee = (saleP * rate) + fixed;
      const totalCost = quickAdjustProduct.unitCostR$ * qty;
      netProfit = saleP - mlFee - totalCost;
    }

    const storeNickname = quickAdjustProduct.mlAccountNickname || activeStoreAccount?.nickname || 'Loja';

    const movement: StockMovement = {
      id: `mov-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      productId: quickAdjustProduct.id,
      sku: quickAdjustProduct.sku,
      mlAccountId: quickAdjustProduct.mlAccountId || selectedAccountId,
      mlAccountNickname: storeNickname,
      type: adjustType,
      quantity: delta,
      previousStock: prev,
      newStock: next,
      reason: adjustReason.trim() || 'Movimentação avulsa de estoque',
      orderIdMl: adjustOrderMl.trim() || undefined,
      unitCostR$: quickAdjustProduct.unitCostR$,
      salePriceR$: quickAdjustProduct.mlSalePriceR$ * qty,
      mlFeeR$: mlFee,
      netProfitR$: netProfit,
      createdAt: nowIso
    };

    setStockMovements(curr => [movement, ...curr]);
    if (onSaveMovementCloud) onSaveMovementCloud(movement);

    // Dispara alerta se a quantidade foi reduzida e atingiu o nível crítico
    if (delta < 0 && next <= quickAdjustProduct.minStockAlert) {
      triggerCriticalStockAlert({
        product: updatedProduct,
        newStock: next,
        previousStock: prev
      });
    }

    const sharedStoresCount = skuStoreCountMap[normalizedSku] || 1;
    onShowToast(
      sharedStoresCount > 1
        ? `Estoque físico atualizado: ${next} un. para ${quickAdjustProduct.sku} (sincronizado em ${sharedStoresCount} lojas ML)`
        : `Estoque atualizado: ${next} un. para ${quickAdjustProduct.sku}`
    );
    setQuickAdjustProduct(null);
  };

  // Create new inventory item linked to ML (tagged with active store & shared SKU stock check)
  const handleCreateNewProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      onShowToast('Informe o título do produto do Mercado Livre.');
      return;
    }

    const targetStoreId = selectedAccountId === 'ALL'
      ? (connectedAccounts[0]?.accountId || '')
      : selectedAccountId;
    const targetStoreObj = connectedAccounts.find(acc => acc.accountId === targetStoreId);
    const targetStoreNickname = targetStoreObj?.nickname || (targetStoreId ? `Loja #${targetStoreId}` : 'Estoque Local');

    const cleanSku = newSku.trim() || `3D-SKU-${Math.floor(1000 + Math.random() * 9000)}`;
    const existingPhysicalSkuMatch = products.find(
      p => p.sku.trim().toUpperCase() === cleanSku.toUpperCase()
    );

    const newProd: InventoryProduct = {
      id: `prod-ml-${targetStoreId}-${Date.now()}`,
      title: newTitle.trim(),
      mlbId: newMlbId.trim().toUpperCase() || undefined,
      mlAccountId: targetStoreId,
      mlAccountNickname: targetStoreNickname,
      sku: cleanSku,
      variation: newVariation.trim() || undefined,
      currentStock: existingPhysicalSkuMatch
        ? existingPhysicalSkuMatch.currentStock
        : Math.max(0, Number(newCurrentStock) || 0),
      minStockAlert: Math.max(1, Number(newMinStock) || 5),
      unitCostR$: Math.max(0, Number(newUnitCost) || 0),
      mlSalePriceR$: Math.max(1, Number(newMlSalePrice) || 39.90),
      listingType: 'classico',
      category: newCategory.trim() || 'Geral',
      status: 'active',
      notes: newNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setProducts(curr => [newProd, ...curr]);
    if (onSaveProductCloud) onSaveProductCloud(newProd);

    // Initial stock entry movement if stock > 0
    if (newProd.currentStock > 0 && !existingPhysicalSkuMatch) {
      const initMovement: StockMovement = {
        id: `mov-${Date.now()}-init`,
        productId: newProd.id,
        sku: newProd.sku,
        mlAccountId: targetStoreId,
        mlAccountNickname: targetStoreNickname,
        type: 'manual_adjustment',
        quantity: newProd.currentStock,
        previousStock: 0,
        newStock: newProd.currentStock,
        reason: `Cadastro inicial de produto na loja ${targetStoreNickname}`,
        createdAt: new Date().toISOString()
      };
      setStockMovements(curr => [initMovement, ...curr]);
      if (onSaveMovementCloud) onSaveMovementCloud(initMovement);
    }

    onShowToast(
      existingPhysicalSkuMatch
        ? `Produto "${newProd.sku}" cadastrado na loja ${targetStoreNickname} compartilhando estoque físico (${newProd.currentStock} un)!`
        : `Produto "${newProd.sku}" cadastrado na loja ${targetStoreNickname} com sucesso!`
    );
    setIsNewProductModalOpen(false);

    // Reset inputs
    setNewTitle('');
    setNewMlbId('');
    setNewSku('');
    setNewVariation('');
    setNewCurrentStock(10);
    setNewMinStock(5);
    setNewUnitCost(12);
    setNewMlSalePrice(49.90);
    setNewNotes('');
  };

  // Delete product
  const handleDeleteProduct = (productId: string, sku: string) => {
    if (confirm(`Tem certeza que deseja remover o produto "${sku}" do estoque ERP?`)) {
      setProducts(curr => curr.filter(p => p.id !== productId));
      if (onDeleteProductCloud) onDeleteProductCloud(productId);
      onShowToast(`Produto "${sku}" removido do ERP.`);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start pb-12 animate-in fade-in duration-300">
      {/* Left Exclusive Store Sidebar for Multi-Account Isolation */}
      <MercadoLivreStoreSidebar
        userId="default-user"
        accounts={connectedAccounts}
        activeAccountId={selectedAccountId}
        selectedAccountId={selectedAccountId}
        allowAllOption={true}
        onSelectAccount={accId => {
          setSelectedAccountId(accId);
          try {
            localStorage.setItem('imprimecusto_active_ml_account', accId);
          } catch {}
        }}
        onAccountsUpdated={(updatedAccounts, newActiveId) => {
          setConnectedAccounts(updatedAccounts);
          if (newActiveId) {
            setSelectedAccountId(newActiveId);
            try {
              localStorage.setItem('imprimecusto_active_ml_account', newActiveId);
            } catch {}
            handleQuickRegisterAllFromMercadoLivre(newActiveId, true);
          }
        }}
        onAccountsChanged={() => {
          fetchConnectedStores();
          fetchMercadoLivreListings();
        }}
        onShowToast={onShowToast}
        productCountsByAccount={productCountsByAccount}
      />

      {/* Right Isolated Store Content */}
      <div className="flex-1 min-w-0 w-full space-y-6">
      {/* Top Banner / ERP Presentation */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 border border-indigo-500/30 p-6 sm:p-8 shadow-2xl text-white">
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-20 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 text-xs font-bold uppercase tracking-wider">
                <Box className="w-3.5 h-3.5 text-indigo-400" />
                <span>ERP & Gestão de Estoque Físico</span>
              </div>
              {activeStoreAccount && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-extrabold">
                  <Store className="w-3.5 h-3.5 text-amber-400" />
                  <span>Loja Isolada: {activeStoreAccount.nickname}</span>
                  <span className="text-[10px] font-mono text-amber-200/80">(#{activeStoreAccount.accountId})</span>
                </div>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Controle de Estoque &{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400">
                {activeStoreAccount ? `Catálogo ${activeStoreAccount.nickname}` : 'Produtos do Mercado Livre'}
              </span>
            </h1>

            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              Catálogo isolado por loja conectada com <strong>estoque físico unificado por SKU</strong>.
              Quando uma peça impressa em 3D é vendida em qualquer conta do Mercado Livre, o saldo físico do SKU é abatido automaticamente em todas as lojas.
            </p>
          </div>

          {/* Quick Header Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setIsNewProductModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 active:scale-95 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Novo Produto ML</span>
            </button>

            <button
              onClick={() => {
                setIsExportMlModalOpen(true);
                fetchMercadoLivreListings();
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition cursor-pointer shadow-lg shadow-emerald-500/15 active:scale-95"
              title="Exportar todos os produtos e estoques da sua conta do Mercado Livre (CSV, Excel, JSON)"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Exportar do Mercado Livre</span>
            </button>

            <button
              onClick={() => handleQuickRegisterAllFromMercadoLivre()}
              disabled={isSyncingWithInventory}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold transition cursor-pointer shadow-lg shadow-amber-500/15 active:scale-95 disabled:opacity-50"
              title="Importar e cadastrar automaticamente todos os produtos e estoques do Mercado Livre dentro do sistema"
            >
              <RotateCcw className={`w-4 h-4 text-amber-400 ${isSyncingWithInventory ? 'animate-spin' : ''}`} />
              <span>{isSyncingWithInventory ? 'Cadastrando...' : 'Cadastrar do ML no ERP'}</span>
            </button>

            {onGoToMercadoLivreTab && (
              <button
                onClick={onGoToMercadoLivreTab}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold transition cursor-pointer"
                title="Acessar o Painel Oficial de Otimização do Mercado Livre"
              >
                <Store className="w-4 h-4 text-amber-400" />
                <span>Otimizador ML</span>
              </button>
            )}

            <button
              onClick={() => setActiveSubTab('notifications')}
              className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border text-xs font-bold transition cursor-pointer ${
                activeSubTab === 'notifications'
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-extrabold shadow-lg shadow-amber-500/20'
                  : 'bg-white/10 hover:bg-white/15 text-slate-200 border-white/15'
              }`}
              title="Configurar Notificações e Alertas por E-mail de Estoque Crítico"
            >
              <Bell className="w-4 h-4 text-amber-400" />
              <span>Alertas por E-mail</span>
              {notificationSettings.emailNotificationsEnabled ? (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              ) : (
                <span className="w-2 h-2 rounded-full bg-slate-500" />
              )}
            </button>
          </div>
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-8 pt-6 border-t border-white/10">
          <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/60 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300 font-medium">Unidades Físicas Prontas</span>
              <Package className="w-4 h-4 text-indigo-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-white">{metrics.totalUnitsInStock}</span>
              <span className="text-xs text-slate-400">em {metrics.totalItems} SKUs</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/60 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300 font-medium">Alertas de Reposição</span>
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-amber-300">{metrics.lowStockCount}</span>
              <span className="text-xs text-amber-400/80">críticos / mínimos</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/60 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300 font-medium">Anúncios Zerados</span>
              <AlertCircle className="w-4 h-4 text-rose-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-black text-rose-400">{metrics.outOfStockCount}</span>
              <span className="text-xs text-rose-400/80">sem pronta entrega</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/60 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300 font-medium">Valor Total Imobilizado</span>
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-xl sm:text-2xl font-black text-emerald-400">
                {formatCurrency(metrics.totalRetailValue)}
              </span>
              <span className="text-[11px] text-slate-400" title={`Custo de produção: ${formatCurrency(metrics.totalCostValue)}`}>
                (venda ML)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveSubTab('products')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
              activeSubTab === 'products'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-900/80'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Produtos & Estoque ({storeIsolatedProducts.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('history')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
              activeSubTab === 'history'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white hover:bg-slate-900/80'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Extrato de Movimentações ({stockMovements.length})</span>
          </button>

          <button
            onClick={() => setActiveSubTab('notifications')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition ${
              activeSubTab === 'notifications'
                ? 'bg-amber-500 text-slate-950 font-extrabold shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-900/80'
            }`}
          >
            <Bell className="w-4 h-4 text-amber-500" />
            <span>Configurações de Alerta & E-mail</span>
            {notificationSettings.emailNotificationsEnabled ? (
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            ) : (
              <span className="w-2 h-2 rounded-full bg-slate-500" />
            )}
          </button>
        </div>

        {/* Low stock pill warning */}
        {metrics.lowStockCount > 0 && activeSubTab === 'products' && (
          <button
            onClick={() => setStockStatusFilter('low_stock')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-semibold transition"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>{metrics.lowStockCount} produtos precisam de reposição</span>
          </button>
        )}
      </div>

      {/* Main Tab: Products Table & Cards */}
      {activeSubTab === 'products' && (
        <div className="space-y-4">
          {/* Gráfico de Barras dos Níveis de Estoque (Recharts) */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-xl space-y-4 text-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                    <BarChart3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                      Distribuição dos Níveis de Estoque
                      {(metrics.lowStockCount > 0 || metrics.outOfStockCount > 0) && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 text-amber-500" />
                          {metrics.lowStockCount + metrics.outOfStockCount} em nível crítico
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-slate-400">
                      Comparativo visual entre estoque atual e estoque mínimo de alerta com destaque para itens críticos.
                    </p>
                  </div>
                </div>
              </div>

              {/* Controles do Gráfico */}
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs">
                  <button
                    onClick={() => setChartViewMode('all')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                      chartViewMode === 'all'
                        ? 'bg-slate-800 text-white shadow-xs'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Todos ({storeIsolatedProducts.length})
                  </button>
                  <button
                    onClick={() => setChartViewMode('critical')}
                    className={`px-3 py-1.5 rounded-lg font-semibold transition flex items-center gap-1.5 ${
                      chartViewMode === 'critical'
                        ? 'bg-amber-500 text-slate-950 font-bold shadow-xs'
                        : 'text-amber-400 hover:text-amber-300'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Críticos ({metrics.lowStockCount + metrics.outOfStockCount})
                  </button>
                </div>

                <button
                  onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                  className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white transition cursor-pointer"
                  title={isChartCollapsed ? 'Expandir gráfico' : 'Recolher gráfico'}
                >
                  {isChartCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!isChartCollapsed && (
              <>
                {/* Legenda de Níveis */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs border-t border-slate-800">
                  <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <span className="w-3 h-3 rounded-md bg-indigo-500 shadow-xs" />
                      <span className="text-[11px] font-medium">Estoque Seguro</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <span className="w-3 h-3 rounded-md bg-amber-500 shadow-xs animate-pulse" />
                      <span className="text-[11px] font-bold text-amber-400">
                        ⚠️ Nível Crítico (≤ Mínimo)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <span className="w-3 h-3 rounded-md bg-rose-500 shadow-xs animate-pulse" />
                      <span className="text-[11px] font-bold text-rose-400">
                        ⛔ Esgotado (0 un)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-300">
                      <span className="w-3 h-3 rounded-md bg-slate-500/40 border border-slate-500/60" />
                      <span className="text-[11px] font-medium text-slate-400">Estoque Mínimo de Alerta</span>
                    </div>
                  </div>

                  <span className="text-[11px] text-slate-400 hidden md:inline">
                    💡 Clique na barra de qualquer produto para abrir a reposição ou baixa rápida
                  </span>
                </div>

                {/* Área do Gráfico */}
                {chartData.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-2xl bg-slate-950/50">
                    Nenhum produto cadastrado corresponde ao filtro selecionado.
                  </div>
                ) : (
                  <div className="w-full h-72 sm:h-80 pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartData}
                        margin={{ top: 15, right: 15, left: -15, bottom: 40 }}
                        onClick={(state: any) => {
                          if (state && state.activePayload && state.activePayload.length) {
                            const clickedItem = state.activePayload[0].payload.rawProduct;
                            if (clickedItem) {
                              setQuickAdjustProduct(clickedItem);
                              setAdjustType(clickedItem.currentStock <= clickedItem.minStockAlert ? 'entry_production' : 'sale_ml');
                              setAdjustQty(clickedItem.currentStock <= clickedItem.minStockAlert ? 5 : 1);
                            }
                          }
                        }}
                      >
                        <CartesianGrid stroke="#334155" strokeDasharray="3 3" opacity={0.3} vertical={false} />
                        <XAxis
                          dataKey="sku"
                          tick={{ fontSize: 11, fill: '#94a3b8' }}
                          interval={0}
                          angle={-30}
                          textAnchor="end"
                          height={45}
                        />
                        <YAxis
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#94a3b8' }}
                        />
                        <Tooltip
                          content={({ active, payload }: any) => {
                            if (active && payload && payload.length) {
                              const item = payload[0].payload;
                              return (
                                <div className="bg-slate-900/95 backdrop-blur-xl border border-white/20 p-3.5 rounded-2xl shadow-2xl text-xs space-y-2 max-w-xs z-50 text-white">
                                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                                    <span className="font-mono text-[11px] font-bold text-indigo-300">{item.sku}</span>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${item.badgeBg}`}>
                                      {item.statusText}
                                    </span>
                                  </div>
                                  <p className="font-semibold text-slate-200 line-clamp-2 leading-snug">{item.title}</p>
                                  {item.mlbId && (
                                    <p className="text-[10px] text-slate-400 font-mono">MLB: {item.mlbId}</p>
                                  )}
                                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                                    <div className="p-2 rounded-xl bg-white/[0.05] border border-white/10">
                                      <span className="text-slate-400 block text-[10px]">Estoque Atual</span>
                                      <span className={`font-black text-sm ${item.isOutOfStock ? 'text-rose-400' : item.isLowStock ? 'text-amber-400' : 'text-emerald-400'}`}>
                                        {item.currentStock} un.
                                      </span>
                                    </div>
                                    <div className="p-2 rounded-xl bg-white/[0.05] border border-white/10">
                                      <span className="text-slate-400 block text-[10px]">Estoque Mínimo</span>
                                      <span className="font-bold text-slate-300 text-sm">{item.minStockAlert} un.</span>
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[10px] text-slate-400">
                                    <span>Venda ML: <strong className="text-emerald-400">{formatCurrency(item.mlSalePriceR$)}</strong></span>
                                    <span>Custo: <strong className="text-slate-300">{formatCurrency(item.unitCostR$)}</strong></span>
                                  </div>
                                  <div className="text-[10px] text-indigo-300/80 text-center italic pt-1">
                                    💡 Clique na barra para abrir ações rápidas
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                          cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                        />
                        <Bar
                          dataKey="minStockAlert"
                          name="Estoque Mínimo"
                          fill="#94a3b8"
                          opacity={0.35}
                          radius={[4, 4, 0, 0]}
                          barSize={14}
                        />
                        <Bar
                          dataKey="currentStock"
                          name="Estoque Atual"
                          radius={[6, 6, 0, 0]}
                          barSize={18}
                        >
                          {chartData.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={entry.statusColor}
                              className="cursor-pointer transition-all hover:opacity-80"
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Filters Bar */}
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-3 text-white">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar por SKU, MLB ID, título do anúncio ou cor..."
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={stockStatusFilter}
                onChange={e => setStockStatusFilter(e.target.value as any)}
                aria-label="Filtrar por status de estoque"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-medium focus:outline-hidden focus:border-indigo-500"
              >
                <option value="all">Todos os Status</option>
                <option value="low_stock">⚠️ Estoque Baixo / Crítico</option>
                <option value="out_of_stock">⛔ Esgotados (0 un)</option>
                <option value="normal">✅ Estoque Normal</option>
              </select>

              {categories.length > 0 && (
                <select
                  value={categoryFilter}
                  onChange={e => setCategoryFilter(e.target.value)}
                  aria-label="Filtrar por categoria de produto"
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-medium focus:outline-hidden focus:border-indigo-500"
                >
                  <option value="all">Todas as Categorias</option>
                  {categories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              )}

              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as any)}
                aria-label="Ordenar produtos"
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-medium focus:outline-hidden focus:border-indigo-500"
              >
                <option value="stock_asc">Menor Estoque (Urgente)</option>
                <option value="stock_desc">Maior Estoque</option>
                <option value="sales">Mais Vendidos no ML</option>
                <option value="value">Maior Valor em Estoque</option>
                <option value="name">Ordem Alfabética</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setIsExportMlModalOpen(true);
                  fetchMercadoLivreListings();
                }}
                className="px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                title="Exportar todos os produtos e estoque da sua conta do Mercado Livre"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exportar Estoque ML</span>
                <span className="sm:hidden">Exportar ML</span>
              </button>
            </div>
          </div>

          {/* Product Items Table / Grid */}
          {filteredProducts.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-slate-900 border border-slate-800 text-white shadow-xl">
              <Package className="w-12 h-12 text-slate-500 mx-auto mb-3 opacity-60" />
              <h3 className="text-base font-bold text-white">Nenhum produto encontrado</h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                Tente ajustar os filtros de busca ou cadastre um novo produto físico vinculado aos seus anúncios do Mercado Livre.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                <button
                  onClick={handleQuickRegisterAllFromMercadoLivre}
                  disabled={isSyncingWithInventory}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-black transition shadow-md shadow-amber-500/20 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${isSyncingWithInventory ? 'animate-spin' : ''}`} />
                  <span>{isSyncingWithInventory ? 'Importando...' : 'Importar & Cadastrar Todos do Mercado Livre'}</span>
                </button>
                <button
                  onClick={() => setIsNewProductModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition border border-slate-700 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Cadastrar Manualmente</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredProducts.map(product => {
                const isOutOfStock = product.currentStock <= 0;
                const isLowStock = !isOutOfStock && product.currentStock <= product.minStockAlert;
                const stockHealth = isOutOfStock ? 'danger' : isLowStock ? 'warning' : 'good';

                // Net profit per unit in ML
                const rate = product.listingType === 'premium' ? 0.19 : 0.14;
                const fixedFee = product.mlSalePriceR$ < 79 ? 6.00 : 0.00;
                const estFee = (product.mlSalePriceR$ * rate) + fixedFee;
                const unitNetProfit = product.mlSalePriceR$ - estFee - product.unitCostR$;
                const marginPercent = ((unitNetProfit / product.mlSalePriceR$) * 100);

                return (
                  <div
                    key={product.id}
                    className={`rounded-2xl border transition-all p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-xl overflow-hidden ${
                      isOutOfStock
                        ? 'bg-slate-900/95 border-rose-500/60 shadow-rose-950/40 ring-1 ring-rose-500/20'
                        : isLowStock
                        ? 'bg-slate-900/95 border-amber-500/60 shadow-amber-950/40 ring-1 ring-amber-500/20'
                        : 'bg-slate-900 border-slate-800 hover:border-indigo-500/50 shadow-slate-950/60 hover:bg-slate-850'
                    }`}
                  >
                    {/* Left: Thumbnail & Details */}
                    <div className="flex items-start gap-3.5 flex-1 min-w-0">
                      {product.thumbnail ? (
                        <img
                          src={product.thumbnail}
                          alt={product.title}
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 border border-slate-700 shadow-md"
                        />
                      ) : (
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-slate-950 flex items-center justify-center shrink-0 border border-slate-800 text-slate-500">
                          <Box className="w-7 h-7" />
                        </div>
                      )}

                      <div className="space-y-1.5 flex-1 min-w-0">
                        {/* Tags */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono text-[10px] font-bold">
                            {product.sku}
                          </span>

                          {(skuStoreCountMap[product.sku.trim().toUpperCase()] || 1) > 1 && (
                            <span
                              className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1"
                              title="Este SKU compartilha e abate do mesmo estoque físico entre suas lojas conectadas"
                            >
                              <Layers className="w-3 h-3 text-emerald-400" />
                              Estoque Físico Unificado ({skuStoreCountMap[product.sku.trim().toUpperCase()]} lojas)
                            </span>
                          )}

                          <span className="px-2 py-0.5 rounded-md bg-slate-800 text-amber-300 border border-amber-500/30 text-[10px] font-bold flex items-center gap-1">
                            <Store className="w-3 h-3 text-amber-400" />
                            {product.mlAccountNickname || activeStoreAccount?.nickname || 'Loja'}
                          </span>

                          {product.mlbId && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono text-[10px] font-bold">
                              {product.mlbId}
                            </span>
                          )}

                          {product.variation && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[10px] font-medium border border-slate-700">
                              {product.variation}
                            </span>
                          )}

                          {product.category && (
                            <span className="text-[10px] text-slate-400 font-medium">
                              • {product.category}
                            </span>
                          )}
                        </div>

                        {/* Title */}
                        <h4 className="text-sm font-bold text-white line-clamp-2 leading-snug">
                          {product.title}
                        </h4>

                        {/* Financial highlights */}
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 pt-0.5">
                          <span>
                            Preço no ML: <strong className="text-white font-bold">{formatCurrency(product.mlSalePriceR$)}</strong>
                          </span>
                          <span>
                            Custo 3D: <strong className="text-slate-200">{formatCurrency(product.unitCostR$)}</strong>
                          </span>
                          <span className="text-emerald-400 font-bold" title="Lucro líquido estimado por venda após taxas do Mercado Livre">
                            Lucro Líq.: {formatCurrency(unitNetProfit)} ({marginPercent.toFixed(0)}%)
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Middle: Stock Level & Warning Badges */}
                    <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800 shrink-0">
                      <div className="flex items-center gap-2">
                        {isOutOfStock ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-300 text-xs font-black border border-rose-500/40 shadow-xs">
                            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                            ESGOTADO
                          </span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-black border border-amber-500/40 shadow-xs">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                            REPOR URGENTE
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold border border-emerald-500/40 shadow-xs">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            ESTOQUE EM DIA
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline gap-1.5">
                        <span className={`text-2xl font-black ${
                          isOutOfStock ? 'text-rose-400' : isLowStock ? 'text-amber-400' : 'text-white'
                        }`}>
                          {product.currentStock}
                        </span>
                        <span className="text-xs text-slate-400">
                          / mín: {product.minStockAlert} un
                        </span>
                      </div>
                    </div>

                    {/* Right: Quick Action Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 xl:pt-0 border-t xl:border-t-0 border-slate-800 shrink-0">
                      {/* -1 Button */}
                      <button
                        onClick={() => handleQuickDelta(product, -1)}
                        disabled={product.currentStock <= 0}
                        title="Baixar 1 unidade (Venda rápida)"
                        className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-slate-700 hover:border-rose-500/40 flex items-center justify-center transition active:scale-95 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>

                      {/* +1 Button */}
                      <button
                        onClick={() => handleQuickDelta(product, 1)}
                        title="Adicionar 1 unidade (Produção concluída)"
                        className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-emerald-500/20 text-slate-300 hover:text-emerald-300 border border-slate-700 hover:border-emerald-500/40 flex items-center justify-center transition active:scale-95 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>

                      {/* Movimentar Lote */}
                      <button
                        onClick={() => handleOpenAdjustModal(product, 'entry_production')}
                        className="px-3 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-500/30 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Layers className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Movimentar</span>
                      </button>

                      {/* Registrar Venda ML */}
                      <button
                        onClick={() => handleOpenAdjustModal(product, 'sale_ml')}
                        className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/30 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Store className="w-3.5 h-3.5 text-amber-400" />
                        <span>Venda ML</span>
                      </button>

                      {/* Editar Produto / Anúncio ML */}
                      <button
                        onClick={() => handleOpenEditProduct(product)}
                        title="Editar todos os campos equivalentes aos anúncios do Mercado Livre"
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-amber-400" />
                        <span>Editar ML</span>
                      </button>

                      {/* Alerta por E-mail (quando crítico/esgotado) */}
                      {(isLowStock || isOutOfStock) && (
                        <button
                          onClick={() => triggerCriticalStockAlert({ product, newStock: product.currentStock })}
                          disabled={isSendingAlert}
                          title="Disparar e-mail de alerta de reposição agora para este produto"
                          className="px-2.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold transition flex items-center gap-1 cursor-pointer disabled:opacity-50 shadow-xs"
                        >
                          <Mail className="w-3.5 h-3.5 text-amber-400" />
                          <span className="hidden xl:inline">Alertar E-mail</span>
                        </button>
                      )}

                      {/* Delete */}
                      <button
                        onClick={() => handleDeleteProduct(product.id, product.sku)}
                        title="Excluir produto do ERP"
                        className="p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Extrato / Movement History Tab */}
      {activeSubTab === 'history' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 shadow-xl flex items-center justify-between text-white">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-400" />
                Histórico Completo de Entradas e Saídas
              </h3>
              <p className="text-xs text-slate-400">
                Auditoria de produção e vendas realizadas nos anúncios do Mercado Livre.
              </p>
            </div>
          </div>

          {stockMovements.length === 0 ? (
            <div className="p-12 text-center rounded-3xl bg-slate-900 border border-slate-800 text-white shadow-xl">
              <History className="w-10 h-10 text-slate-500 mx-auto mb-2 opacity-50" />
              <p className="text-xs text-slate-400">Nenhuma movimentação registrada até o momento.</p>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 shadow-xl overflow-hidden divide-y divide-slate-800">
              {stockMovements.map(mov => {
                const prod = products.find(p => p.id === mov.productId);
                const isPositive = mov.quantity > 0;

                return (
                  <div key={mov.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs bg-slate-900/90 hover:bg-slate-850 transition">
                    <div className="flex items-start gap-3">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        mov.type === 'entry_production'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : mov.type === 'sale_ml'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                      }`}>
                        {mov.type === 'entry_production' ? (
                          <Layers className="w-4 h-4" />
                        ) : mov.type === 'sale_ml' ? (
                          <Store className="w-4 h-4" />
                        ) : (
                          <RotateCcw className="w-4 h-4" />
                        )}
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-white">
                            {prod?.sku || 'Produto'}
                          </span>
                          {prod && (
                            <span className="text-slate-400 truncate max-w-xs">
                              - {prod.title}
                            </span>
                          )}
                        </div>

                        <p className="text-slate-300">
                          {mov.reason}
                          {mov.orderIdMl && (
                            <strong className="text-amber-400 ml-1">
                              (Pedido ML #{mov.orderIdMl})
                            </strong>
                          )}
                        </p>

                        <div className="text-[11px] text-slate-400 flex items-center gap-2 pt-0.5">
                          <span>{new Date(mov.createdAt).toLocaleString('pt-BR')}</span>
                          <span>• Saldo: {mov.previousStock} ➔ <strong className="text-white">{mov.newStock} un</strong></span>
                          {mov.netProfitR$ !== undefined && (
                            <span className="text-emerald-400 font-semibold">
                              • Lucro Líquido: {formatCurrency(mov.netProfitR$)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right sm:text-right font-black text-sm">
                      <span className={isPositive ? 'text-emerald-400' : 'text-rose-400'}>
                        {isPositive ? `+${mov.quantity}` : mov.quantity} un
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-Aba: Configurações de Notificação por E-mail & Alertas de Nível Crítico */}
      {activeSubTab === 'notifications' && (
        <div className="space-y-6 animate-in fade-in duration-300">
          {/* Header Card */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4 text-white">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <Bell className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white flex items-center gap-2">
                    Configurações de Alerta & Notificação por E-mail
                    {notificationSettings.emailNotificationsEnabled ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        ATIVO
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-800 text-slate-400 border border-slate-700">
                        PAUSADO
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                    Receba avisos instantâneos por e-mail sempre que os produtos vinculados ao Mercado Livre atingirem o nível crítico de segurança configurado (estoque menor ou igual ao mínimo de alerta) ou zerarem para evitar anúncios pausados.
                  </p>
                </div>
              </div>

              {/* Botões de Ação Rápida no Topo */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const sampleProd = products.find(p => p.currentStock <= p.minStockAlert) || products[0];
                    if (sampleProd) {
                      triggerCriticalStockAlert({
                        product: sampleProd,
                        newStock: sampleProd.currentStock,
                        isTest: true
                      });
                    }
                  }}
                  disabled={isSendingAlert}
                  className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs"
                  title="Disparar e-mail de teste imediato para validar entrega"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSendingAlert ? 'Disparando...' : 'Testar Disparo Agora'}</span>
                </button>

                {metrics.lowStockCount + metrics.outOfStockCount > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const criticalList = products.filter(p => p.currentStock <= p.minStockAlert);
                      if (criticalList.length === 0) return;
                      for (const prod of criticalList) {
                        await triggerCriticalStockAlert({ product: prod, newStock: prod.currentStock });
                      }
                      onShowToast(`🚨 Alertas disparados para todos os ${criticalList.length} produtos críticos!`);
                    }}
                    disabled={isSendingAlert}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white text-xs font-bold shadow-md shadow-rose-600/30 transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Disparar Todos Críticos ({metrics.lowStockCount + metrics.outOfStockCount})</span>
                  </button>
                )}
              </div>
            </div>

            {/* Configuração Principal */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-800">
              {/* Campo de E-mail de Destino */}
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-indigo-400" />
                      E-mail de Notificação
                    </label>
                    <span className="text-[10px] text-slate-400">Destinatário dos Alertas</span>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={emailInput}
                      onChange={e => setEmailInput(e.target.value)}
                      placeholder="seuemail@exemplo.com.br"
                      className="flex-1 px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white font-mono focus:outline-hidden focus:border-indigo-500 transition"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = emailInput.trim();
                        if (!clean || !clean.includes('@')) {
                          onShowToast('Informe um e-mail válido.');
                          return;
                        }
                        setNotificationSettings(prev => ({ ...prev, notificationEmail: clean }));
                        onShowToast(`E-mail de alerta salvo: ${clean}`);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center gap-1 shrink-0 cursor-pointer shadow-md shadow-indigo-600/30"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Salvar</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-400 leading-snug">
                    Os e-mails de alerta serão enviados para este endereço com o assunto e especificações da peça 3D a ser produzida.
                  </p>
                </div>

                {/* Switch de Ativação Geral */}
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-xs font-bold text-slate-200 block">
                      Disparar Alertas Automaticamente
                    </span>
                    <span className="text-[11px] text-slate-400 block">
                      Dispara quando baixas de vendas no Mercado Livre ou ajustes manuais atingirem o nível crítico.
                    </span>
                  </div>

                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notificationSettings.emailNotificationsEnabled}
                      onChange={e => {
                        const next = e.target.checked;
                        setNotificationSettings(prev => ({ ...prev, emailNotificationsEnabled: next }));
                        onShowToast(next ? 'Notificações por e-mail ATIVADAS.' : 'Notificações por e-mail DESATIVADAS.');
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-slate-800 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>
              </div>

              {/* Critérios e Gatilhos de Disparo */}
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Settings className="w-4 h-4 text-amber-400" />
                    Regras de Disparo de Alerta
                  </span>

                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notificationSettings.alertOnLowStock}
                        onChange={e => setNotificationSettings(prev => ({ ...prev, alertOnLowStock: e.target.checked }))}
                        className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500 mt-0.5"
                      />
                      <div className="text-xs">
                        <span className="font-semibold text-slate-200 block">
                          Nível Crítico (Estoque ≤ Mínimo de Alerta)
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Dispara aviso assim que o estoque atinge a margem de segurança configurada para cada SKU.
                        </span>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notificationSettings.alertOnOutOfStock}
                        onChange={e => setNotificationSettings(prev => ({ ...prev, alertOnOutOfStock: e.target.checked }))}
                        className="rounded border-slate-700 bg-slate-900 text-rose-600 focus:ring-rose-500 mt-0.5"
                      />
                      <div className="text-xs">
                        <span className="font-semibold text-rose-400 block flex items-center gap-1">
                          <AlertOctagon className="w-3.5 h-3.5" />
                          Estoque Zerado / Esgotado (0 unidades)
                        </span>
                        <span className="text-[11px] text-slate-400">
                          Alerta urgente com prioridade máxima para evitar penalidade de atraso e pausa no anúncio do ML.
                        </span>
                      </div>
                    </label>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950 border border-indigo-500/30 text-xs text-indigo-200 flex items-start gap-3">
                  <div className="p-1 rounded-lg bg-indigo-500/20 text-indigo-400 shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <strong className="block font-bold mb-0.5 text-white">Disparo em Tempo Real</strong>
                    O sistema dispara o alerta automaticamente no momento em que você dá baixa numa venda do Mercado Livre ou quando qualquer movimentação reduzir o saldo para o nível crítico.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Produtos em Nível Crítico Atual */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4 text-white">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  Produtos em Nível Crítico que Precisam de Reposição ({metrics.lowStockCount + metrics.outOfStockCount})
                </h4>
                <p className="text-xs text-slate-400">
                  Estes itens atingiram o limite mínimo de estoque e podem ter alertas disparados por e-mail a qualquer momento.
                </p>
              </div>
            </div>

            {storeIsolatedProducts.filter(p => p.currentStock <= p.minStockAlert).length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-slate-950 border border-emerald-500/30 text-emerald-300 text-xs space-y-1">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="font-bold text-sm text-white">Nenhum produto em nível crítico nesta loja!</p>
                <p className="text-slate-400">Todos os produtos cadastrados nesta conta estão com estoque seguro acima do limite mínimo.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl overflow-hidden bg-slate-950">
                {storeIsolatedProducts
                  .filter(p => p.currentStock <= p.minStockAlert)
                  .map(p => {
                    const isZero = p.currentStock <= 0;
                    return (
                      <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-900/60 transition">
                        <div className="flex items-center gap-3">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isZero ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'}`} />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-white">{p.sku}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isZero ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'}`}>
                                {isZero ? 'ESGOTADO (0 un)' : 'ESTOQUE CRÍTICO'}
                              </span>
                            </div>
                            <p className="text-slate-300 font-medium truncate max-w-md">{p.title}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 self-end sm:self-auto">
                          <div className="text-right">
                            <span className="text-slate-400 text-[10px] block">Estoque Físico / Mínimo</span>
                            <span className={`font-black text-sm ${isZero ? 'text-rose-400' : 'text-amber-400'}`}>
                              {p.currentStock} / {p.minStockAlert} un
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => triggerCriticalStockAlert({ product: p, newStock: p.currentStock })}
                            disabled={isSendingAlert}
                            className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-xs font-bold transition flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            title="Disparar e-mail de alerta agora para este produto"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Enviar Alerta</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Histórico de Alertas Disparados */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl space-y-4 text-white">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-indigo-400" />
                  Histórico de E-mails de Alerta Disparados ({alertLogs.length})
                </h4>
                <p className="text-xs text-slate-400">
                  Registro de notificações enviadas para controle e auditoria.
                </p>
              </div>

              {alertLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAlertLogs([]);
                    onShowToast('Histórico de alertas limpo.');
                  }}
                  className="text-[11px] text-slate-400 hover:text-rose-400 transition cursor-pointer"
                >
                  Limpar Histórico
                </button>
              )}
            </div>

            {alertLogs.length === 0 ? (
              <div className="p-8 text-center rounded-2xl bg-slate-950 border border-slate-800 text-slate-400 text-xs">
                Nenhum alerta disparado ainda. Faça um teste acima ou aguarde a primeira baixa crítica.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl overflow-hidden bg-slate-950">
                {alertLogs.slice(0, 15).map(log => (
                  <div key={log.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-900/60 transition">
                    <div className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-white">{log.productSku}</span>
                          <span className="text-[11px] text-slate-400 font-mono">
                            {new Date(log.timestamp).toLocaleString('pt-BR')}
                          </span>
                        </div>
                        <p className="text-slate-400 text-[11px] truncate max-w-sm">
                          {log.productTitle} — {log.message}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] self-end sm:self-auto font-mono">
                      <span className="text-slate-400">Destinatário: <strong className="text-slate-200">{log.recipientEmail}</strong></span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 font-bold border border-indigo-500/30">
                        {log.stockLevel} un. restantes
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      </div>

      {/* MODAL: Movimentar Estoque / Registrar Venda */}
      {quickAdjustProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-white space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-white">Movimentação de Estoque</h3>
                <p className="text-xs text-slate-400">{quickAdjustProduct.sku} - {quickAdjustProduct.title}</p>
              </div>
              <button
                onClick={() => setQuickAdjustProduct(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdjustment} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Tipo de Movimentação
                </label>
                <select
                  value={adjustType}
                  onChange={e => setAdjustType(e.target.value as StockMovementType)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                >
                  <option value="entry_production">📦 Entrada de Lote (Produção 3D Pronta)</option>
                  <option value="sale_ml">🛍️ Saída / Venda no Mercado Livre</option>
                  <option value="manual_adjustment">🔄 Ajuste Manual de Inventário</option>
                  <option value="loss_defect">⚠️ Baixa por Avaria / Defeito de Peça</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Quantidade de Peças
                </label>
                <input
                  type="number"
                  min="1"
                  value={adjustQty}
                  onChange={e => setAdjustQty(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold text-white focus:outline-hidden focus:border-indigo-500"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Estoque atual: <strong className="text-white">{quickAdjustProduct.currentStock} un</strong> ➔ Novo estoque:{' '}
                  <strong className="text-indigo-400">
                    {adjustType === 'entry_production'
                      ? quickAdjustProduct.currentStock + adjustQty
                      : Math.max(0, quickAdjustProduct.currentStock - adjustQty)}{' '}
                    un
                  </strong>
                </span>
              </div>

              {adjustType === 'sale_ml' && (
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Número do Pedido / Venda Mercado Livre (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: 20000049281"
                    value={adjustOrderMl}
                    onChange={e => setAdjustOrderMl(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Motivo / Observações
                </label>
                <input
                  type="text"
                  placeholder="Ex: Lote de 10 suportes pretos impressos na Bambu A1"
                  value={adjustReason}
                  onChange={e => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setQuickAdjustProduct(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-md shadow-indigo-600/30"
                >
                  Confirmar Movimentação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Cadastrar Novo Produto ML */}
      {isNewProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl p-6 text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-white flex items-center gap-2">
                  <Package className="w-5 h-5 text-indigo-400" />
                  Cadastrar Produto de Estoque (Mercado Livre)
                </h3>
                <p className="text-xs text-slate-400">
                  Vincule um anúncio do ML ao controle de peças acabadas
                </p>
              </div>
              <button
                onClick={() => setIsNewProductModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewProduct} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Título do Produto / Anúncio *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Suporte Articulado Dobrável Desk Stand para Celular"
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Código MLB (Mercado Livre)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: MLB_EXEMPLO"
                    value={newMlbId}
                    onChange={e => setNewMlbId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    SKU Interno da Oficina
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: 3D-SUP-01"
                    value={newSku}
                    onChange={e => setNewSku(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Variação / Cor / Material
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Preto Fosco (PETG)"
                    value={newVariation}
                    onChange={e => setNewVariation(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Categoria
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: Suportes & Acessórios"
                    value={newCategory}
                    onChange={e => setNewCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Estoque Físico Atual (Pronto)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newCurrentStock}
                    onChange={e => setNewCurrentStock(parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Estoque Mínimo (Alerta)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newMinStock}
                    onChange={e => setNewMinStock(parseInt(e.target.value) || 5)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-amber-400 focus:outline-hidden focus:border-indigo-500 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Custo de Impressão 3D (R$)
                  </label>
                  <input
                    type="number"
                    step="0.10"
                    value={newUnitCost}
                    onChange={e => setNewUnitCost(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-200 mb-1">
                    Preço de Venda no ML (R$)
                  </label>
                  <input
                    type="number"
                    step="0.10"
                    value={newMlSalePrice}
                    onChange={e => setNewMlSalePrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-emerald-400 focus:outline-hidden focus:border-indigo-500 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-200 mb-1">
                  Notas de Produção / Observações
                </label>
                <textarea
                  rows={2}
                  placeholder="Ex: Imprimir com bico 0.4mm, 3 paredes e 15% de infill Gyroid."
                  value={newNotes}
                  onChange={e => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewProductModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-md shadow-indigo-600/30"
                >
                  Salvar no Estoque
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Editar Produto / Anúncio do Mercado Livre */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl text-white overflow-hidden">
            {/* Header */}
            <div className="p-5 sm:p-6 border-b border-slate-800 flex items-start justify-between gap-4 bg-slate-950/70">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <Edit3 className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-lg sm:text-xl text-white">
                      Editar Anúncio & Produto no Estoque
                    </h3>
                    {editForm.mlbId && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        <Store className="w-3 h-3 text-amber-400" />
                        {editForm.mlbId}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Edite todos os campos equivalentes aos anúncios do Mercado Livre (Preço, Estoque, Ficha Técnica, Envio e Garantia).
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tab Navigation */}
            <div className="flex items-center gap-2 p-2 px-4 sm:px-6 bg-slate-950/40 border-b border-slate-800 overflow-x-auto">
              <button
                type="button"
                onClick={() => setEditActiveTab('general')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  editActiveTab === 'general'
                    ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Store className="w-3.5 h-3.5" />
                <span>Identificação & Anúncio</span>
              </button>

              <button
                type="button"
                onClick={() => setEditActiveTab('pricing_stock')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  editActiveTab === 'pricing_stock'
                    ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <DollarSign className="w-3.5 h-3.5" />
                <span>Preço, Custos & Estoque</span>
              </button>

              <button
                type="button"
                onClick={() => setEditActiveTab('tech_specs')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  editActiveTab === 'tech_specs'
                    ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Ficha Técnica & Atributos ML</span>
              </button>

              <button
                type="button"
                onClick={() => setEditActiveTab('shipping_warranty')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  editActiveTab === 'shipping_warranty'
                    ? 'bg-amber-500 text-slate-950 shadow-md font-black'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                <span>Envio & Garantia</span>
              </button>
            </div>

            {/* Form Content */}
            <form onSubmit={handleSaveEditedProduct} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                {/* TAB 1: General */}
                {editActiveTab === 'general' && (
                  <div className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-bold text-slate-200">
                          Título do Anúncio (Limite ML: 60 caracteres) <span className="text-rose-400">*</span>
                        </label>
                        <span className={`text-[11px] font-mono font-bold ${
                          (editForm.title?.length || 0) > 60 ? 'text-rose-400' : 'text-slate-400'
                        }`}>
                          {editForm.title?.length || 0}/60 caracteres
                        </span>
                      </div>
                      <input
                        type="text"
                        value={editForm.title || ''}
                        onChange={e => setEditForm(prev => ({ ...prev, title: e.target.value }))}
                        placeholder="Ex: Suporte Articulado Para Headset Impressão 3D Mesa"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-semibold"
                        required
                      />
                      {(editForm.title?.length || 0) > 60 && (
                        <p className="text-[11px] text-rose-400 mt-1 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          O Mercado Livre permite no máximo 60 caracteres no título.
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Código MLB (ID do Anúncio)
                        </label>
                        <input
                          type="text"
                          value={editForm.mlbId || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, mlbId: e.target.value.toUpperCase() }))}
                          placeholder="Ex: MLB_EXEMPLO"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-amber-300 font-mono font-bold focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          SKU do Vendedor (seller_custom_field) <span className="text-rose-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={editForm.sku || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, sku: e.target.value }))}
                          placeholder="Ex: 3D-SUP-01"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-indigo-300 font-mono font-bold focus:outline-hidden focus:border-indigo-500"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Variação / Cor / Acabamento
                        </label>
                        <input
                          type="text"
                          value={editForm.variation || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, variation: e.target.value }))}
                          placeholder="Ex: Preto Fosco / Silk Dourado"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Categoria no Mercado Livre
                        </label>
                        <input
                          type="text"
                          value={editForm.category || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, category: e.target.value }))}
                          placeholder="Ex: Decoração & Utilidades"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Link Oficial do Anúncio (Permalink)
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="url"
                            value={editForm.permalink || ''}
                            onChange={e => setEditForm(prev => ({ ...prev, permalink: e.target.value }))}
                            placeholder="https://produto.mercadolivre.com.br/MLB-..."
                            className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 focus:outline-hidden focus:border-indigo-500"
                          />
                          {editForm.permalink && (
                            <a
                              href={editForm.permalink}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-2 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1 hover:bg-amber-500/30 transition shrink-0"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Ver ML</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-200 mb-1">
                        URL da Foto / Imagem Principal (Thumbnail)
                      </label>
                      <div className="flex items-center gap-3">
                        {editForm.thumbnail ? (
                          <img
                            src={editForm.thumbnail}
                            alt="Preview"
                            className="w-14 h-14 rounded-xl object-cover bg-slate-950 border border-slate-800 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0 text-slate-600">
                            <Box className="w-6 h-6" />
                          </div>
                        )}
                        <input
                          type="url"
                          value={editForm.thumbnail || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, thumbnail: e.target.value }))}
                          placeholder="https://http2.mlstatic.com/D_NQ_NP_..."
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-200 mb-1">
                        Descrição Completa do Anúncio (Texto Oficial ML)
                      </label>
                      <textarea
                        rows={4}
                        value={editForm.description || ''}
                        onChange={e => setEditForm(prev => ({ ...prev, description: e.target.value }))}
                        placeholder="Descreva detalhadamente o produto, dimensões, processo de fabricação 3D, cuidados e itens inclusos na embalagem..."
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-hidden focus:border-indigo-500 leading-relaxed font-sans"
                      />
                    </div>
                  </div>
                )}

                {/* TAB 2: Pricing & Stock */}
                {editActiveTab === 'pricing_stock' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                          <DollarSign className="w-4 h-4 text-emerald-400" />
                          Preços & Custos
                        </h4>

                        <div>
                          <label className="block text-xs font-bold text-slate-200 mb-1">
                            Preço de Venda no Mercado Livre (R$) <span className="text-rose-400">*</span>
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="1"
                            value={editForm.mlSalePriceR$ ?? 0}
                            onChange={e => setEditForm(prev => ({ ...prev, mlSalePriceR$: parseFloat(e.target.value) || 0 }))}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-base font-black text-emerald-400 focus:outline-hidden focus:border-emerald-500"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-200 mb-1">
                            Custo Unitário de Impressão 3D (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={editForm.unitCostR$ ?? 0}
                            onChange={e => setEditForm(prev => ({ ...prev, unitCostR$: parseFloat(e.target.value) || 0 }))}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-slate-200 focus:outline-hidden focus:border-indigo-500"
                          />
                          <p className="text-[10px] text-slate-500 mt-1">Filamento gasto + energia + depreciação + embalagem.</p>
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                          <Package className="w-4 h-4 text-indigo-400" />
                          Estoque Físico & Alertas
                        </h4>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold text-slate-200 mb-1">
                              Estoque Atual
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={editForm.currentStock ?? 0}
                              onChange={e => setEditForm(prev => ({ ...prev, currentStock: parseInt(e.target.value) || 0 }))}
                              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-base font-black text-white focus:outline-hidden focus:border-indigo-500"
                            />
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-slate-200 mb-1">
                              Alerta Mínimo
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={editForm.minStockAlert ?? 2}
                              onChange={e => setEditForm(prev => ({ ...prev, minStockAlert: parseInt(e.target.value) || 2 }))}
                              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-base font-black text-amber-400 focus:outline-hidden focus:border-indigo-500"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-200 mb-1">
                            Estoque Reservado (Separação / Aguardando Envio)
                          </label>
                          <input
                            type="number"
                            min="0"
                            value={editForm.reservedStock ?? 0}
                            onChange={e => setEditForm(prev => ({ ...prev, reservedStock: parseInt(e.target.value) || 0 }))}
                            className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-300 focus:outline-hidden focus:border-indigo-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Financial Simulator Banner */}
                    {(() => {
                      const saleP = Number(editForm.mlSalePriceR$) || 0;
                      const costP = Number(editForm.unitCostR$) || 0;
                      const isPrem = editForm.listingType === 'premium';
                      const rate = isPrem ? 0.19 : 0.14;
                      const fixedFee = saleP > 0 && saleP < 79 ? 6.00 : 0.00;
                      const mlFee = (saleP * rate) + fixedFee;
                      const netProfit = saleP - mlFee - costP;
                      const margin = saleP > 0 ? (netProfit / saleP) * 100 : 0;

                      return (
                        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-slate-950 to-indigo-950/40 border border-emerald-500/30 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Comissão ML Est.</span>
                            <div className="text-sm font-black text-rose-300 mt-0.5">
                              - {formatCurrency(mlFee)}
                            </div>
                            <span className="text-[9px] text-slate-500">{isPrem ? '19% (Premium)' : '14% (Clássico)'} {fixedFee > 0 ? '+ R$ 6' : ''}</span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Custo Peça 3D</span>
                            <div className="text-sm font-black text-slate-300 mt-0.5">
                              - {formatCurrency(costP)}
                            </div>
                            <span className="text-[9px] text-slate-500">Impressão & Insumos</span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Lucro Líquido Unit.</span>
                            <div className={`text-base font-black mt-0.5 ${netProfit > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {formatCurrency(netProfit)}
                            </div>
                            <span className="text-[9px] text-emerald-400 font-bold">Livre no Bolso</span>
                          </div>

                          <div>
                            <span className="text-[10px] text-slate-400 uppercase tracking-wider">Margem Líquida</span>
                            <div className={`text-base font-black mt-0.5 ${margin >= 40 ? 'text-emerald-400' : margin >= 20 ? 'text-amber-400' : 'text-rose-400'}`}>
                              {margin.toFixed(1)}%
                            </div>
                            <span className="text-[9px] text-slate-400">{margin >= 40 ? 'Alta Rentabilidade' : margin >= 20 ? 'Margem Saudável' : 'Atenção aos custos'}</span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* TAB 3: Technical Specs & Attributes */}
                {editActiveTab === 'tech_specs' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Marca / Fabricante
                        </label>
                        <input
                          type="text"
                          value={editForm.brand || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, brand: e.target.value }))}
                          placeholder="Ex: ImprimeCusto 3D"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Modelo
                        </label>
                        <input
                          type="text"
                          value={editForm.model || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, model: e.target.value }))}
                          placeholder="Ex: Suporte Articulado V2"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Material de Fabricação
                        </label>
                        <input
                          type="text"
                          value={editForm.material || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, material: e.target.value }))}
                          placeholder="Ex: PLA Premium Biodegradável / PETG"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Dimensões (C x L x A)
                        </label>
                        <input
                          type="text"
                          value={editForm.dimensions || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, dimensions: e.target.value }))}
                          placeholder="Ex: 20 x 12 x 12 cm"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Peso Líquido da Peça (gramas)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={editForm.weightGrams ?? 150}
                          onChange={e => setEditForm(prev => ({ ...prev, weightGrams: parseInt(e.target.value) || 0 }))}
                          placeholder="Ex: 145"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-bold"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          EAN / GTIN / Código Universal
                        </label>
                        <input
                          type="text"
                          value={editForm.gtin || ''}
                          onChange={e => setEditForm(prev => ({ ...prev, gtin: e.target.value }))}
                          placeholder="Ex: 7891234567890 ou Não se aplica"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-amber-300 font-mono focus:outline-hidden focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-200 mb-1">
                        Notas Internas de Produção 3D
                      </label>
                      <textarea
                        rows={3}
                        value={editForm.notes || ''}
                        onChange={e => setEditForm(prev => ({ ...prev, notes: e.target.value }))}
                        placeholder="Ex: Bico 0.4mm, altura de camada 0.16mm, 3 paredes, 15% infill Gyroid, temperatura bico 210°C mesa 60°C. Tempo médio: 3h40min."
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-hidden focus:border-indigo-500"
                      />
                    </div>
                  </div>
                )}

                {/* TAB 4: Shipping, Condition & Warranty */}
                {editActiveTab === 'shipping_warranty' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Tipo de Anúncio ML
                        </label>
                        <select
                          value={editForm.listingType || 'classico'}
                          onChange={e => setEditForm(prev => ({ ...prev, listingType: e.target.value as any }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-bold"
                        >
                          <option value="classico">Clássico (Taxa menor ~14%)</option>
                          <option value="premium">Premium (Sem juros até 12x ~19%)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Status do Anúncio
                        </label>
                        <select
                          value={editForm.status || 'active'}
                          onChange={e => setEditForm(prev => ({ ...prev, status: e.target.value as any }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-bold"
                        >
                          <option value="active">🟢 Ativo (À venda no ML)</option>
                          <option value="paused">🟡 Pausado</option>
                          <option value="archived">⚪ Arquivado</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Condição do Item
                        </label>
                        <select
                          value={editForm.condition || 'new'}
                          onChange={e => setEditForm(prev => ({ ...prev, condition: e.target.value as any }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500 font-bold"
                        >
                          <option value="new">Novo (Fabricação Própria 3D)</option>
                          <option value="reconditioned">Recondicionado</option>
                          <option value="used">Usado</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-white">Frete Grátis Mercado Envios</div>
                          <p className="text-[11px] text-slate-400">Ativa a tag verde de frete grátis nos resultados de busca.</p>
                        </div>
                        <input
                          type="checkbox"
                          checked={Boolean(editForm.freeShipping)}
                          onChange={e => setEditForm(prev => ({ ...prev, freeShipping: e.target.checked }))}
                          className="w-5 h-5 accent-emerald-500 rounded cursor-pointer"
                        />
                      </div>

                      <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                        <label className="block text-xs font-bold text-white mb-1">
                          Disponibilidade de Estoque (Dias para Fabricação)
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="0"
                            max="45"
                            value={editForm.manufacturingLeadDays ?? 0}
                            onChange={e => setEditForm(prev => ({ ...prev, manufacturingLeadDays: parseInt(e.target.value) || 0 }))}
                            className="w-20 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-white"
                          />
                          <span className="text-xs text-slate-400">
                            {(editForm.manufacturingLeadDays || 0) === 0 ? '🟢 Pronta Entrega (Envio em 24h)' : `🟡 ${editForm.manufacturingLeadDays} dias úteis de produção`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Tipo de Garantia
                        </label>
                        <select
                          value={editForm.warrantyType || 'Garantia do vendedor'}
                          onChange={e => setEditForm(prev => ({ ...prev, warrantyType: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                        >
                          <option value="Garantia do vendedor">Garantia do vendedor</option>
                          <option value="Garantia de fábrica">Garantia de fábrica</option>
                          <option value="Sem garantia">Sem garantia</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-200 mb-1">
                          Prazo da Garantia
                        </label>
                        <select
                          value={editForm.warrantyTime || '30 dias'}
                          onChange={e => setEditForm(prev => ({ ...prev, warrantyTime: e.target.value }))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white focus:outline-hidden focus:border-indigo-500"
                        >
                          <option value="30 dias">30 dias</option>
                          <option value="60 dias">60 dias</option>
                          <option value="90 dias">90 dias (Código de Defesa do Consumidor)</option>
                          <option value="1 ano">1 ano</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-4 sm:px-6 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-600/30 flex items-center gap-2 cursor-pointer active:scale-95"
                >
                  <Check className="w-4 h-4" />
                  <span>Salvar Alterações do Produto</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Exportar Produtos & Estoque do Mercado Livre */}
      {isExportMlModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in">
          <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl text-white overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 sm:p-6 border-b border-slate-800 flex items-start justify-between gap-4 bg-slate-950/60">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center shrink-0">
                  <Store className="w-6 h-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-lg sm:text-xl text-white">
                      Exportar Produtos & Estoque do Mercado Livre
                    </h3>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      API Oficial
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {mlAccountInfo?.nickname ? `Conta Mercado Livre: ${mlAccountInfo.nickname}` : 'Conta Oficial'} • Exporte seu catálogo completo com níveis de estoque em planilha ou integre ao estoque do app.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsExportMlModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Action Buttons Toolbar */}
            <div className="p-4 sm:px-6 bg-slate-950/40 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportMlCsv}
                  disabled={loadingMlExport || mlListings.length === 0}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-600/20 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                  title="Baixar planilha compatível com Microsoft Excel, LibreOffice e Google Planilhas"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Baixar Planilha Excel (CSV)</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportMlJson}
                  disabled={loadingMlExport || mlListings.length === 0}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs flex items-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                  title="Baixar catálogo e estoque completo em arquivo JSON estruturado"
                >
                  <FileText className="w-4 h-4 text-amber-400" />
                  <span>Baixar JSON</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyMlToClipboard}
                  disabled={loadingMlExport || mlListings.length === 0}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-bold text-xs flex items-center gap-2 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                  title="Copiar dados tabulados para colar diretamente no Excel"
                >
                  {copiedToClipboard ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-slate-400" />}
                  <span>{copiedToClipboard ? 'Copiado!' : 'Copiar Tabela'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncMlToInventory}
                  disabled={loadingMlExport || isSyncingWithInventory || mlListings.length === 0}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-indigo-600/20 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                  title="Atualizar ou cadastrar todos esses produtos no Controle de Estoque interno"
                >
                  <RotateCcw className={`w-4 h-4 ${isSyncingWithInventory ? 'animate-spin' : ''}`} />
                  <span>{isSyncingWithInventory ? 'Sincronizando...' : 'Sincronizar com Meu Estoque'}</span>
                </button>

                <button
                  type="button"
                  onClick={fetchMercadoLivreListings}
                  disabled={loadingMlExport}
                  className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition disabled:opacity-50"
                  title="Recarregar dados do Mercado Livre"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingMlExport ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 sm:px-6 bg-slate-900 border-b border-slate-800/80">
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Total de Anúncios</span>
                <div className="text-xl font-black text-white mt-0.5">{mlListings.length}</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Unidades em Estoque ML</span>
                <div className="text-xl font-black text-emerald-400 mt-0.5">
                  {mlListings.reduce((acc, i) => acc + (i.availableQuantity || 0), 0)}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Anúncios Ativos</span>
                <div className="text-xl font-black text-indigo-400 mt-0.5">
                  {mlListings.filter(i => i.status === 'active').length}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <span className="text-[11px] text-slate-400">Estoque Crítico ou Zerado</span>
                <div className="text-xl font-black text-amber-400 mt-0.5">
                  {mlListings.filter(i => (i.availableQuantity || 0) <= 3).length}
                </div>
              </div>
            </div>

            {/* Search and Filters inside Modal */}
            <div className="p-4 sm:px-6 bg-slate-950/60 border-b border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={exportSearchTerm}
                  onChange={e => setExportSearchTerm(e.target.value)}
                  placeholder="Filtrar por título ou MLB ID..."
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                {(['all', 'active', 'paused', 'critical'] as const).map(f => {
                  const labels = {
                    all: 'Todos',
                    active: 'Ativos',
                    paused: 'Pausados',
                    critical: '⚠️ Críticos (≤3 un)'
                  };
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setExportStatusFilter(f)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                        exportStatusFilter === f
                          ? 'bg-amber-500 text-slate-950 shadow-md'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {labels[f]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Table Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-2">
              {loadingMlExport ? (
                <div className="py-20 text-center space-y-3">
                  <RefreshCw className="w-8 h-8 text-amber-400 animate-spin mx-auto" />
                  <p className="text-sm font-bold text-white">Carregando catálogo e estoques do Mercado Livre...</p>
                  <p className="text-xs text-slate-400">Consultando a API oficial dos seus anúncios</p>
                </div>
              ) : mlListings.length === 0 ? (
                <div className="py-16 text-center text-slate-400">
                  <Store className="w-10 h-10 mx-auto text-slate-600 mb-2" />
                  <p className="text-sm font-bold text-white">Nenhum produto retornado da conta</p>
                  <p className="text-xs text-slate-500 mt-1">Verifique a conexão da sua conta na aba de Otimizador Mercado Livre.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-800">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead className="bg-slate-950 text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-3 px-3">Produto</th>
                        <th className="py-3 px-3">MLB ID</th>
                        <th className="py-3 px-3 text-center">Estoque ML</th>
                        <th className="py-3 px-3 text-right">Preço Venda</th>
                        <th className="py-3 px-3 text-center">Vendas</th>
                        <th className="py-3 px-3 text-center">Status</th>
                        <th className="py-3 px-3 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 bg-slate-900/60">
                      {mlListings
                        .filter(item => {
                          if (exportStatusFilter === 'active') return item.status === 'active';
                          if (exportStatusFilter === 'paused') return item.status === 'paused';
                          if (exportStatusFilter === 'critical') return (item.availableQuantity || 0) <= 3;
                          return true;
                        })
                        .filter(item => {
                          if (!exportSearchTerm.trim()) return true;
                          const t = exportSearchTerm.toLowerCase();
                          return item.title.toLowerCase().includes(t) || item.id.toLowerCase().includes(t);
                        })
                        .map(item => {
                          const isZero = (item.availableQuantity || 0) <= 0;
                          const isCrit = !isZero && (item.availableQuantity || 0) <= 3;
                          return (
                            <tr key={item.id} className="hover:bg-slate-800/50 transition">
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-3">
                                  {item.thumbnail ? (
                                    <img
                                      src={item.thumbnail}
                                      alt={item.title}
                                      className="w-10 h-10 rounded-lg object-cover bg-slate-950 border border-slate-800 shrink-0"
                                      loading="lazy"
                                    />
                                  ) : (
                                    <div className="w-10 h-10 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center shrink-0">
                                      <Package className="w-5 h-5 text-slate-500" />
                                    </div>
                                  )}
                                  <div className="min-w-0 max-w-sm">
                                    <p className="font-bold text-white truncate text-xs" title={item.title}>
                                      {item.title}
                                    </p>
                                    <div className="flex items-center gap-2 mt-0.5">
                                      <span className="text-[10px] text-slate-400">{item.categoryName || 'Mercado Livre'}</span>
                                      {item.freeShipping && (
                                        <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded border border-emerald-500/20">
                                          Frete Grátis
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-mono text-[11px] text-amber-300">
                                {item.id}
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black ${
                                  isZero
                                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 ring-1 ring-rose-500/20'
                                    : isCrit
                                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                }`}>
                                  {item.availableQuantity ?? 0} un
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right font-black text-white">
                                {formatCurrency(item.price || 0)}
                              </td>
                              <td className="py-3 px-3 text-center font-bold text-slate-300">
                                {item.soldQuantity ?? 0}
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  item.status === 'active'
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                    : 'bg-slate-700 text-slate-300'
                                }`}>
                                  {item.status === 'active' ? 'Ativo' : 'Pausado'}
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right">
                                {item.permalink && (
                                  <a
                                    href={item.permalink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-bold transition border border-slate-700"
                                    title="Ver anúncio no Mercado Livre"
                                  >
                                    <span>Ver ML</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:px-6 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="text-slate-400">
                Total de <strong className="text-white">{mlListings.length}</strong> produtos carregados diretamente da sua conta oficial do Mercado Livre.
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={handleExportMlCsv}
                  disabled={loadingMlExport || mlListings.length === 0}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Exportar Planilha (CSV)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsExportMlModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

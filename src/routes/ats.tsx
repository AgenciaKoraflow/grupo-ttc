import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { useData } from "@/contexts/DataContext";
import { useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Plus,
  Pencil,
  Trash2,
  Radio,
  Activity,
  Search,
} from "lucide-react";
import { TablePagination } from "@/components/TablePagination";
import { usePageTitle } from "@/hooks/usePageTitle";
import { toast } from "sonner";

export const Route = createFileRoute("/ats")({
  component: AtsPage,
});

const C = {
  primary: "oklch(0.50 0.225 255)",
  muted: "oklch(0.46 0.028 252)",
};

function StatCard({ label, value, icon: Icon, color }: { label: string; value: number; icon: React.ElementType; color: string }) {
  return (
    <div className="bg-card border border-border/60 rounded-xl p-4" style={{ boxShadow: "0 1px 3px oklch(0.115 0.028 252 / 0.06)" }}>
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 rounded-lg flex items-center justify-center" style={{ background: `${color}15` }}>
          <Icon className="h-5 w-5" style={{ color }} />
        </div>
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </div>
    </div>
  );
}

const PAGE_SIZE = 25;

function AtsPage() {
  usePageTitle("ATs");
  const { isAdmin } = useAuth();
  const { ats, ocorrencias, addAT, updateAT, deleteAT } = useData();

  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [municipio, setMunicipio] = useState("");
  const [siglaAt, setSiglaAt] = useState("");
  const [nomeAt, setNomeAt] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editMunicipio, setEditMunicipio] = useState("");
  const [editSiglaAt, setEditSiglaAt] = useState("");
  const [editNomeAt, setEditNomeAt] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const emUsoPorAt = useMemo(() => {
    const map = new Map<string, number>();
    ocorrencias.forEach(o => {
      if (!o.at_id) return;
      map.set(o.at_id, (map.get(o.at_id) ?? 0) + 1);
    });
    return map;
  }, [ocorrencias]);

  const stats = useMemo(() => {
    const municipios = new Set(ats.map(a => a.municipio)).size;
    return { total: ats.length, municipios };
  }, [ats]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return ats
      .filter(a =>
        a.municipio.toLowerCase().includes(q) ||
        a.sigla_at.toLowerCase().includes(q) ||
        a.nome_at.toLowerCase().includes(q)
      )
      .sort((a, b) => a.municipio.localeCompare(b.municipio) || a.sigla_at.localeCompare(b.sigla_at));
  }, [ats, search]);

  const paginated = useMemo(
    () => filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [filtered, page],
  );
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  if (!isAdmin) {
    return (
      <AppLayout>
        <div className="p-6 flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <Radio className="h-12 w-12 text-muted-foreground/30" />
          <p className="text-lg font-semibold text-muted-foreground">Acesso restrito</p>
          <p className="text-sm text-muted-foreground/70">Apenas administradores podem gerenciar ATs.</p>
        </div>
      </AppLayout>
    );
  }

  const resetForm = () => { setMunicipio(""); setSiglaAt(""); setNomeAt(""); };

  const handleAdd = () => {
    if (!municipio.trim() || !siglaAt.trim() || !nomeAt.trim()) return;
    addAT({ municipio: municipio.trim(), sigla_at: siglaAt.trim().toUpperCase(), nome_at: nomeAt.trim() });
    resetForm();
    setOpen(false);
    toast.success("AT adicionado");
  };

  const handleEdit = () => {
    if (!editId || !editMunicipio.trim() || !editSiglaAt.trim() || !editNomeAt.trim()) return;
    updateAT(editId, {
      municipio: editMunicipio.trim(),
      sigla_at: editSiglaAt.trim().toUpperCase(),
      nome_at: editNomeAt.trim(),
    });
    setEditId(null);
    toast.success("AT atualizado");
  };

  const handleDelete = () => {
    if (!deleteId) return;
    const emUso = emUsoPorAt.get(deleteId) ?? 0;
    if (emUso > 0) {
      toast.error("AT em uso", {
        description: `Este AT está vinculado a ${emUso} ${emUso === 1 ? "ocorrência" : "ocorrências"}. Não é possível excluir.`,
      });
      setDeleteId(null);
      return;
    }
    deleteAT(deleteId);
    setDeleteId(null);
    toast.success("AT excluído");
  };

  const deleteTarget = deleteId ? ats.find(a => a.id === deleteId) : null;

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-5 max-w-6xl mx-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Radio className="h-6 w-6" />
              ATs
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Cadastre as Assistências Técnicas usadas no formulário de nova ocorrência
            </p>
          </div>
          <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) resetForm(); }}>
            <DialogTrigger asChild>
              <Button
                size="sm"
                className="gap-1"
                style={{ background: "linear-gradient(135deg, oklch(0.50 0.225 255), oklch(0.44 0.245 272))" }}
              >
                <Plus className="h-4 w-4" /> Novo AT
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Novo AT</DialogTitle></DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Município</Label>
                  <Input value={municipio} onChange={(e) => setMunicipio(e.target.value)} placeholder="Ex: São Paulo" />
                </div>
                <div className="space-y-2">
                  <Label>Sigla</Label>
                  <Input value={siglaAt} onChange={(e) => setSiglaAt(e.target.value)} placeholder="Ex: VT" maxLength={10} />
                </div>
                <div className="space-y-2">
                  <Label>Nome</Label>
                  <Input value={nomeAt} onChange={(e) => setNomeAt(e.target.value)} placeholder="Ex: Vila Talarico" onKeyDown={(e) => e.key === "Enter" && handleAdd()} />
                </div>
              </div>
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
                <Button onClick={handleAdd} disabled={!municipio.trim() || !siglaAt.trim() || !nomeAt.trim()}>Criar</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <StatCard label="Total de ATs" value={stats.total} icon={Radio} color={C.primary} />
          <StatCard label="Municípios" value={stats.municipios} icon={Activity} color={C.muted} />
        </div>

        <div className="border border-border/60 rounded-xl bg-card" style={{ boxShadow: "0 1px 3px oklch(0.115 0.028 252 / 0.06), 0 4px 12px oklch(0.115 0.028 252 / 0.04)" }}>
          <div className="p-3 border-b border-border/60">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/50" />
              <Input
                placeholder="Buscar por município, sigla ou nome..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                className="pl-9 h-9"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableHead className="pl-4">Município</TableHead>
                  <TableHead>Sigla</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead className="text-center">Em uso</TableHead>
                  <TableHead className="w-[100px] pr-4 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      {search ? "Nenhum AT encontrado para essa busca" : "Nenhum AT cadastrado"}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginated.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="font-medium pl-4 max-w-[200px]">
                        <span className="truncate block" title={a.municipio}>{a.municipio}</span>
                      </TableCell>
                      <TableCell><span className="text-sm font-semibold">{a.sigla_at}</span></TableCell>
                      <TableCell className="max-w-[240px]">
                        <span className="truncate block text-sm text-muted-foreground" title={a.nome_at}>{a.nome_at}</span>
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="text-sm text-muted-foreground">{emUsoPorAt.get(a.id) ?? 0}</span>
                      </TableCell>
                      <TableCell className="pr-4">
                        <div className="flex items-center justify-end gap-1">
                          <Dialog open={editId === a.id} onOpenChange={(o) => { if (!o) setEditId(null); }}>
                            <DialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => {
                                  setEditId(a.id);
                                  setEditMunicipio(a.municipio);
                                  setEditSiglaAt(a.sigla_at);
                                  setEditNomeAt(a.nome_at);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader><DialogTitle>Editar AT</DialogTitle></DialogHeader>
                              <div className="space-y-4">
                                <div className="space-y-2">
                                  <Label>Município</Label>
                                  <Input value={editMunicipio} onChange={(e) => setEditMunicipio(e.target.value)} />
                                </div>
                                <div className="space-y-2">
                                  <Label>Sigla</Label>
                                  <Input value={editSiglaAt} onChange={(e) => setEditSiglaAt(e.target.value)} maxLength={10} />
                                </div>
                                <div className="space-y-2">
                                  <Label>Nome</Label>
                                  <Input value={editNomeAt} onChange={(e) => setEditNomeAt(e.target.value)} />
                                </div>
                              </div>
                              <DialogFooter>
                                <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
                                <Button onClick={handleEdit} disabled={!editMunicipio.trim() || !editSiglaAt.trim() || !editNomeAt.trim()}>Salvar</Button>
                              </DialogFooter>
                            </DialogContent>
                          </Dialog>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleteId(a.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <TablePagination
            page={page}
            totalPages={totalPages}
            total={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            className="border-t border-border/60"
          />
        </div>

        <Dialog open={!!deleteId} onOpenChange={(o) => { if (!o) setDeleteId(null); }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Trash2 className="h-5 w-5 text-destructive" />
                Excluir AT
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground py-2">
              Tem certeza que deseja excluir <strong>{deleteTarget?.sigla_at} - {deleteTarget?.nome_at}</strong>? Esta ação não pode ser desfeita.
            </p>
            <DialogFooter>
              <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
              <Button variant="destructive" onClick={handleDelete}>Excluir</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}

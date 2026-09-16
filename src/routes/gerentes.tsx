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
import { Plus, Pencil, Trash2, UserCog, Search } from "lucide-react";
import { TablePagination } from "@/components/TablePagination";
import { usePageTitle } from "@/hooks/usePageTitle";
import { toast } from "sonner";

export const Route = createFileRoute("/gerentes")({
  component: GerentesPage,
});

const C = {
  primary: "oklch(0.50 0.225 255)",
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

function GerentesPage() {
  usePageTitle("Gerentes");
  const { isAdmin } = useAuth();
  const { gerentes, ocorrencias, addGerente, updateGerente, deleteGerente } = useData();

  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [nome, setNome] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [page, setPage] = useState(0);

  const emUsoPorGerente = useMemo(() => {
    const map = new Map<string, number>();
    ocorrencias.forEach(o => {
      if (!o.gerente_id) return;
      map.set(o.gerente_id, (map.get(o.gerente_id) ?? 0) + 1);
    });
    return map;
  }, [ocorrencias]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return gerentes
      .filter(g => g.nome.toLowerCase().includes(q))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }, [gerentes, search]);

  const paginated = useMemo(
    () => filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    [filtered, page],
  );
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  if (!isAdmin) {
    return (
      <AppLayout>
        <div className="p-6 flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <UserCog className="h-12 w-12 text-muted-foreground/30" />
          <p className="text-lg font-semibold text-muted-foreground">Acesso restrito</p>
          <p className="text-sm text-muted-foreground/70">Apenas administradores podem gerenciar gerentes.</p>
        </div>
      </AppLayout>
    );
  }

  const handleAdd = () => {
    if (!nome.trim()) return;
    addGerente(nome.trim());
    setNome("");
    setOpen(false);
    toast.success("Gerente adicionado");
  };

  const handleEdit = () => {
    if (!editId || !editNome.trim()) return;
    updateGerente(editId, { nome: editNome.trim() });
    setEditId(null);
    toast.success("Gerente atualizado");
  };

  const handleDelete = () => {
    if (!deleteId) return;
    const emUso = emUsoPorGerente.get(deleteId) ?? 0;
    if (emUso > 0) {
      toast.error("Gerente em uso", {
        description: `Este gerente está vinculado a ${emUso} ${emUso === 1 ? "ocorrência" : "ocorrências"}. Não é possível excluir.`,
      });
      setDeleteId(null);
      return;
    }
    deleteGerente(deleteId);
    setDeleteId(null);
    toast.success("Gerente excluído");
  };

  const deleteTarget = deleteId ? gerentes.find(g => g.id === deleteId) : null;

  return (
    <AppLayout>
      <div className="p-4 sm:p-6 space-y-5 max-w-4xl mx-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <UserCog className="h-6 w-6" />
              Gerentes
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Cadastre os Gerentes Icomon usados no formulário de nova ocorrência
            </p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button
                size="sm"
                className="gap-1"
                style={{ background: "linear-gradient(135deg, oklch(0.50 0.225 255), oklch(0.44 0.245 272))" }}
              >
                <Plus className="h-4 w-4" /> Novo Gerente
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Novo Gerente</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <Label>Nome</Label>
                <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex: Carlos Silva" onKeyDown={(e) => e.key === "Enter" && handleAdd()} />
              </div>
              <DialogFooter>
                <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
                <Button onClick={handleAdd} disabled={!nome.trim()}>Criar</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <StatCard label="Total de Gerentes" value={gerentes.length} icon={UserCog} color={C.primary} />

        <div className="border border-border/60 rounded-xl bg-card" style={{ boxShadow: "0 1px 3px oklch(0.115 0.028 252 / 0.06), 0 4px 12px oklch(0.115 0.028 252 / 0.04)" }}>
          <div className="p-3 border-b border-border/60">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/50" />
              <Input
                placeholder="Buscar por nome..."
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
                  <TableHead className="pl-4">Nome</TableHead>
                  <TableHead className="text-center">Em uso</TableHead>
                  <TableHead className="w-[100px] pr-4 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                      {search ? "Nenhum gerente encontrado para essa busca" : "Nenhum gerente cadastrado"}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginated.map((g) => (
                    <TableRow key={g.id}>
                      <TableCell className="font-medium pl-4 max-w-[240px]">
                        <span className="truncate block" title={g.nome}>{g.nome}</span>
                      </TableCell>
                      <TableCell className="text-center">
                        <span className="text-sm text-muted-foreground">{emUsoPorGerente.get(g.id) ?? 0}</span>
                      </TableCell>
                      <TableCell className="pr-4">
                        <div className="flex items-center justify-end gap-1">
                          <Dialog open={editId === g.id} onOpenChange={(o) => { if (!o) setEditId(null); }}>
                            <DialogTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => { setEditId(g.id); setEditNome(g.nome); }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader><DialogTitle>Editar Gerente</DialogTitle></DialogHeader>
                              <div className="space-y-3">
                                <Label>Nome</Label>
                                <Input value={editNome} onChange={(e) => setEditNome(e.target.value)} />
                              </div>
                              <DialogFooter>
                                <DialogClose asChild><Button variant="outline">Cancelar</Button></DialogClose>
                                <Button onClick={handleEdit} disabled={!editNome.trim()}>Salvar</Button>
                              </DialogFooter>
                            </DialogContent>
                          </Dialog>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            onClick={() => setDeleteId(g.id)}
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
                Excluir Gerente
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground py-2">
              Tem certeza que deseja excluir <strong>{deleteTarget?.nome}</strong>? Esta ação não pode ser desfeita.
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

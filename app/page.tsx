
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  FileText,
  Plus,
  Search,
  Home,
  Users,
  Clock,
  MoreHorizontal,
  Settings,
  Upload,
  Sparkles,
  LogOut,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

type Document = {
  id: string;
  title: string;
  owner_id: string;
  updated_at: string;
};

function markdownToTiptap(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const content: any[] = [];

  let bulletItems: any[] = [];
  let orderedItems: any[] = [];

  function flushLists() {
    if (bulletItems.length) {
      content.push({ type: "bulletList", content: bulletItems });
      bulletItems = [];
    }

    if (orderedItems.length) {
      content.push({ type: "orderedList", content: orderedItems });
      orderedItems = [];
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      flushLists();
      continue;
    }

    const heading = trimmed.match(/^##\s+(.+)$/);

    if (heading) {
      flushLists();
      content.push({
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: heading[1] }],
      });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      if (orderedItems.length) flushLists();

      bulletItems.push({
        type: "listItem",
        content: [{
          type: "paragraph",
          content: [{
            type: "text",
            text: trimmed.replace(/^[-*]\s+/, ""),
          }],
        }],
      });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      if (bulletItems.length) flushLists();

      orderedItems.push({
        type: "listItem",
        content: [{
          type: "paragraph",
          content: [{
            type: "text",
            text: trimmed.replace(/^\d+\.\s+/, ""),
          }],
        }],
      });
      continue;
    }

    flushLists();

    content.push({
      type: "paragraph",
      content: [{ type: "text", text: trimmed }],
    });
  }

  flushLists();

  return {
    type: "doc",
    content: content.length ? content : [{ type: "paragraph" }],
  };
}

export default function HomePage() {
  const router = useRouter();

  const [documents, setDocuments] = useState<Document[]>([]);
  const [sharedDocuments, setSharedDocuments] = useState<Document[]>([]);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState("My Documents");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userId, setUserId] = useState("");
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    async function loadDocuments() {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      setUserEmail(user.email ?? "");
      setUserId(user.id);

      // Load documents owned by the current user
      const { data, error: documentsError } = await supabase
        .from("documents")
        .select("id, title, owner_id, updated_at")
        .eq("owner_id", user.id)
        .order("updated_at", { ascending: false });

      if (documentsError) {
        setError(documentsError.message);
      } else {
        setDocuments(data ?? []);
      }

      // Load documents shared with the current user
      // IMPORTANT: These column names match your Supabase table.
      const { data: sharedData, error: sharedError } = await supabase
        .from("document_shares")
        .select("document_id, permission")
        .eq("shared_with_user_id", user.id);

      if (sharedError) {
        setError(sharedError.message);
      } else {
        const sharedIds = (sharedData ?? []).map(
          (share) => share.document_id
        );

        if (sharedIds.length > 0) {
          const { data: sharedDocs, error: sharedDocsError } =
            await supabase
              .from("documents")
              .select("id, title, owner_id, updated_at")
              .in("id", sharedIds)
              .order("updated_at", { ascending: false });

          if (sharedDocsError) {
            setError(sharedDocsError.message);
          } else {
            setSharedDocuments(sharedDocs ?? []);
          }
        } else {
          setSharedDocuments([]);
        }
      }

      setLoading(false);
    }

    loadDocuments();
  }, [router]);

  async function createDocument() {
    setCreating(true);
    setError("");

    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      setCreating(false);
      return;
    }

    const { data, error } = await supabase
      .from("documents")
      .insert({
        title: "Untitled document",
        owner_id: user.id,
        content: {
          type: "doc",
          content: [{ type: "paragraph" }],
        },
      })
      .select("id, title, owner_id, updated_at")
      .single();

    if (error) {
      setError(error.message);
      setCreating(false);
      return;
    }

    setDocuments((previous) => [data, ...previous]);
    setCreating(false);
    router.push(`/documents/${data.id}`);
  }

  async function importFile(file: File) {
    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!["txt", "md"].includes(extension || "")) {
      setError("Please select a TXT or Markdown file.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError("File size must be less than 2 MB.");
      return;
    }

    setCreating(true);
    setError("");

    try {
      const text = await file.text();
      const content = markdownToTiptap(text);
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error } = await supabase
        .from("documents")
        .insert({
          title: file.name.replace(/\.(txt|md)$/i, ""),
          owner_id: user.id,
          content,
        })
        .select("id, title, owner_id, updated_at")
        .single();

      if (error) {
        setError(error.message);
        return;
      }

      setDocuments((previous) => [data, ...previous]);
      router.push(`/documents/${data.id}`);
    } catch {
      setError("Unable to import this file. Please try again.");
    } finally {
      setCreating(false);
    }
  }

  async function renameDocument(doc: Document) {
    if (doc.owner_id !== userId) return;

    const newTitle = window.prompt("Enter the new document name:", doc.title);

    if (newTitle === null) return;

    const trimmedTitle = newTitle.trim();

    if (!trimmedTitle) {
      setError("Document title cannot be empty.");
      return;
    }

    if (trimmedTitle === doc.title) return;

    setActionLoading(true);
    setError("");
    setOpenMenuId(null);

    const supabase = createClient();

    const { data, error } = await supabase
      .from("documents")
      .update({
        title: trimmedTitle,
        updated_at: new Date().toISOString(),
      })
      .eq("id", doc.id)
      .eq("owner_id", userId)
      .select("id, title, owner_id, updated_at")
      .single();

    if (error) {
      setError(error.message);
    } else if (data) {
      setDocuments((previous) =>
        previous.map((item) => item.id === doc.id ? data : item)
      );
    }

    setActionLoading(false);
  }

  async function deleteDocument(doc: Document) {
    if (doc.owner_id !== userId) return;

    const confirmed = window.confirm(
      `Are you sure you want to delete "${doc.title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setActionLoading(true);
    setError("");
    setOpenMenuId(null);

    const supabase = createClient();

    const { error } = await supabase
      .from("documents")
      .delete()
      .eq("id", doc.id)
      .eq("owner_id", userId);

    if (error) {
      setError(error.message);
    } else {
      setDocuments((previous) =>
        previous.filter((item) => item.id !== doc.id)
      );
    }

    setActionLoading(false);
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const sourceDocuments =
    activeTab === "Shared with Me" ? sharedDocuments : documents;

  const filteredDocuments = sourceDocuments.filter((doc) =>
    doc.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-slate-800">
      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-5 md:flex md:flex-col">
          <div className="mb-10 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <FileText size={22} />
            </div>
            <div>
              <h1 className="text-xl font-bold">Ajaia Docs</h1>
              <p className="text-xs text-slate-400">Workspace</p>
            </div>
          </div>

          <button
            onClick={createDocument}
            disabled={creating}
            className="mb-8 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Plus size={19} />
            {creating ? "Working..." : "New document"}
          </button>

          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Workspace
          </p>

          <nav className="space-y-2">
            {[
              { name: "My Documents", icon: Home },
              { name: "Shared with Me", icon: Users },
              { name: "Recent", icon: Clock },
            ].map((item) => (
              <button
                key={item.name}
                onClick={() => {
                  setActiveTab(item.name);
                  setOpenMenuId(null);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium ${
                  activeTab === item.name
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-500 hover:bg-slate-50"
                }`}
              >
                <item.icon size={18} />
                {item.name}
              </button>
            ))}
          </nav>

          <div className="mt-auto border-t border-slate-100 pt-5">
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-slate-500 hover:bg-slate-50"
            >
              <Settings size={18} />
              Settings
            </button>

            <div className="mt-4 rounded-xl bg-slate-50 p-3">
              <p className="truncate text-sm font-semibold">
                {userEmail || "Your account"}
              </p>
              <button
                onClick={signOut}
                className="mt-3 flex items-center gap-2 text-sm text-red-600 hover:text-red-700"
              >
                <LogOut size={16} />
                Sign out
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 p-5 md:p-10">
          <header className="mb-10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-slate-400">Workspace / Documents</p>
              <h2 className="mt-2 text-3xl font-bold">Good to see you!</h2>
              <p className="mt-2 text-slate-500">
                Create, organize and collaborate on your documents.
              </p>
            </div>

            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-600 font-bold text-white">
              {userEmail ? userEmail[0].toUpperCase() : "U"}
            </div>
          </header>

          {/* Search and Create */}
          <div className="mb-8 flex flex-wrap items-center gap-3">
            <div className="flex min-w-[200px] flex-1 items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <Search size={19} className="text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your documents..."
                className="w-full bg-transparent text-sm outline-none"
              />
            </div>

            <button
              onClick={createDocument}
              disabled={creating}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus size={18} />
              Create document
            </button>
          </div>

          {/* Quick Actions */}
          <div className="mb-10 grid gap-4 sm:grid-cols-2">
            <button
              onClick={createDocument}
              disabled={creating}
              className="flex items-center gap-4 rounded-2xl border border-indigo-100 bg-indigo-50 p-5 text-left hover:border-indigo-300"
            >
              <div className="rounded-xl bg-white p-3 text-indigo-600">
                <FileText size={25} />
              </div>
              <div>
                <p className="font-semibold">Blank document</p>
                <p className="mt-1 text-sm text-slate-500">
                  Start writing from scratch
                </p>
              </div>
            </button>

            <label
              className={`flex items-center gap-4 rounded-2xl border border-purple-100 bg-purple-50 p-5 ${
                creating
                  ? "cursor-not-allowed opacity-50"
                  : "cursor-pointer hover:border-purple-300"
              }`}
            >
              <div className="rounded-xl bg-white p-3 text-purple-600">
                <Upload size={25} />
              </div>

              <div>
                <p className="font-semibold">
                  {creating ? "Importing..." : "Import a file"}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Upload TXT or Markdown files
                </p>
              </div>

              <input
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                className="hidden"
                disabled={creating}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) importFile(file);
                  e.currentTarget.value = "";
                }}
              />
            </label>
          </div>

          {/* Documents */}
          <section>
            <div className="mb-5">
              <h3 className="text-xl font-bold">{activeTab}</h3>
              <p className="mt-1 text-sm text-slate-400">
                {activeTab === "Shared with Me"
                  ? "Documents other people have shared with you"
                  : "Your workspace documents"}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700"
              >
                {error}
                <button
                  onClick={() => setError("")}
                  className="ml-3 font-semibold underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {loading ? (
              <div className="rounded-2xl bg-white p-12 text-center text-slate-500">
                Loading your documents...
              </div>
            ) : filteredDocuments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
                {activeTab === "Shared with Me" ? (
                  <Users className="mx-auto mb-3 text-slate-300" size={35} />
                ) : (
                  <FileText className="mx-auto mb-3 text-slate-300" size={35} />
                )}
                <p className="font-semibold">
                  {activeTab === "Shared with Me"
                    ? "No shared documents yet"
                    : "No documents found"}
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  {activeTab === "Shared with Me"
                    ? "Documents shared with you will appear here."
                    : "Create a new document to get started."}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredDocuments.map((doc) => {
                  const isOwner = doc.owner_id === userId;

                  return (
                    <div
                      key={doc.id}
                      onClick={() => {
                        if (!openMenuId && !actionLoading) {
                          router.push(`/documents/${doc.id}`);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !openMenuId) {
                          router.push(`/documents/${doc.id}`);
                        }
                      }}
                      className="relative cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-indigo-400 hover:shadow-lg"
                    >
                      <div className="mb-5 flex items-center justify-between">
                        <div className="rounded-xl bg-blue-100 p-3 text-blue-600">
                          <FileText size={22} />
                        </div>

                        {isOwner && (
                          <div className="relative">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(
                                  openMenuId === doc.id ? null : doc.id
                                );
                              }}
                              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              title="Document options"
                            >
                              <MoreHorizontal size={20} />
                            </button>

                            {openMenuId === doc.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-10 z-20 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
                              >
                                <button
                                  type="button"
                                  onClick={() => renameDocument(doc)}
                                  disabled={actionLoading}
                                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                                >
                                  <Pencil size={16} />
                                  Rename
                                </button>

                                <button
                                  type="button"
                                  onClick={() => deleteDocument(doc)}
                                  disabled={actionLoading}
                                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                                >
                                  <Trash2 size={16} />
                                  Delete
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setOpenMenuId(null)}
                                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-50"
                                >
                                  <X size={16} />
                                  Close
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <h4 className="truncate font-semibold">{doc.title}</h4>

                      <p className="mt-2 text-sm text-slate-400">
                        Edited {new Date(doc.updated_at).toLocaleString()}
                      </p>

                      <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                        <span className="text-xs text-slate-400">
                          {isOwner ? "You" : "Shared with you"}
                        </span>

                        <span className="flex items-center gap-1 text-xs text-indigo-600">
                          <Sparkles size={13} />
                          Document
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}

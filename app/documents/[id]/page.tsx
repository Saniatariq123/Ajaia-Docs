
"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import { createClient } from "@/lib/supabase/client";

import {
  ArrowLeft,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  List,
  ListOrdered,
  Heading2,
  Save,
  Share2,
  X,
} from "lucide-react";

function DocumentEditorContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params.id;

  const [title, setTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [isOwner, setIsOwner] = useState(false);
  const [canEdit, setCanEdit] = useState(false);

  const [showShare, setShowShare] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState("");
  const [permission, setPermission] = useState("viewer");
  const [sharing, setSharing] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2] },
      }),
      Underline,
    ],
    content: "",
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          "min-h-[450px] p-6 outline-none text-slate-900 " +
          "prose prose-slate max-w-none " +
          "[&_p]:text-slate-900 " +
          "[&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-slate-900 " +
          "[&_ul]:list-disc [&_ul]:pl-6 " +
          "[&_ol]:list-decimal [&_ol]:pl-6 " +
          "[&_li]:text-slate-900 [&_li]:my-1 " +
          "[&_strong]:text-slate-900 " +
          "[&_em]:text-slate-900",
      },
    },
  });

  // LOAD DOCUMENT AND CHECK PERMISSIONS
  useEffect(() => {
    if (!editor || !id) return;

    let cancelled = false;

    async function loadDocument() {
      if (!editor) return;

      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (cancelled) return;

      if (authError || !user) {
        router.replace("/login");
        return;
      }

      const { data, error: documentError } = await supabase
        .from("documents")
        .select("*")
        .eq("id", id)
        .single();

      if (cancelled) return;

      if (documentError || !data) {
        setError(
          documentError?.message || "Document not found or access denied."
        );
        setLoading(false);
        return;
      }

      const owner = data.owner_id === user.id;
      let editorPermission = owner;

      // Check sharing permission for non-owners
      if (!owner) {
        const { data: share, error: shareError } = await supabase
          .from("document_shares")
          .select("permission")
          .eq("document_id", id)
          .eq("shared_with_user_id", user.id)
          .maybeSingle();

        if (cancelled) return;

        if (shareError || !share) {
          setError("You do not have permission to access this document.");
          setLoading(false);
          return;
        }

        editorPermission = share.permission === "editor";
      }

      if (cancelled) return;

      // Keep this check to satisfy TypeScript null checking
      if (!editor) return;

      setIsOwner(owner);
      setCanEdit(editorPermission);

      editor.commands.setContent(
        data.content || {
          type: "doc",
          content: [{ type: "paragraph" }],
        }
      );

      editor.setEditable(editorPermission);
      setTitle(data.title || "");
      setLoading(false);
    }

    loadDocument();

    return () => {
      cancelled = true;
    };
  }, [editor, id, router]);

  // SAVE DOCUMENT
  async function saveDocument() {
    if (!editor || !canEdit) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Please sign in again.");
        return;
      }

      const { error: saveError } = await supabase
        .from("documents")
        .update({
          title: title.trim() || "Untitled document",
          content: editor.getJSON(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (saveError) {
        setError(saveError.message);
      } else {
        setMessage("Document saved successfully.");
      }
    } catch {
      setError("Something went wrong while saving the document.");
    } finally {
      setSaving(false);
    }
  }

  // SHARE DOCUMENT OR UPDATE EXISTING PERMISSION
  async function shareDocument() {
    const email = recipientEmail.trim().toLowerCase();

    if (!email) {
      setError("Please enter the recipient's email.");
      return;
    }

    setSharing(true);
    setError("");
    setMessage("");

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user || !isOwner) {
        setError("Only the document owner can share this document.");
        return;
      }

      if (email === user.email?.toLowerCase()) {
        setError("You cannot share a document with yourself.");
        return;
      }

      // Find recipient using their registered profile email
      const { data: recipient, error: profileError } = await supabase
        .from("profiles")
        .select("id")
        .ilike("email", email)
        .maybeSingle();

      if (profileError) {
        setError(profileError.message);
        return;
      }

      if (!recipient) {
        setError("No registered user found with this email.");
        return;
      }

      // Insert new share or update existing permission
      const { error: shareError } = await supabase
        .from("document_shares")
        .upsert(
          {
            document_id: id,
            shared_by_user_id: user.id,
            shared_with_user_id: recipient.id,
            permission: permission,
          },
          {
            onConflict: "document_id,shared_with_user_id",
          }
        );

      if (shareError) {
        setError(shareError.message);
        return;
      }

      setMessage(
        `Document shared with ${email} successfully. Permission: ${permission}.`
      );

      setRecipientEmail("");
      setShowShare(false);
    } catch {
      setError("Something went wrong while sharing the document.");
    } finally {
      setSharing(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-700">
        Loading document...
      </div>
    );
  }

  if (error && !editor) {
    return (
      <div className="min-h-screen bg-slate-50 p-10">
        <p className="mb-4 text-red-600">{error}</p>
        <button
          onClick={() => router.push("/")}
          className="text-indigo-600 hover:underline"
        >
          Back to documents
        </button>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-white px-5 py-4">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="flex items-center gap-2 text-sm text-slate-600 hover:text-indigo-600"
        >
          <ArrowLeft size={18} />
          Back to documents
        </button>

        <div className="flex flex-wrap gap-2">
          {isOwner && (
            <button
              type="button"
              onClick={() => {
                setError("");
                setShowShare(true);
              }}
              className="flex items-center gap-2 rounded-xl border border-indigo-200 px-4 py-2.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              <Share2 size={17} />
              Share
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={saveDocument}
              disabled={saving || !editor}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save size={17} />
              {saving ? "Saving..." : "Save document"}
            </button>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-4xl p-5 md:p-10">
        {!canEdit && (
          <div className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            Viewer access — you can read this document but cannot edit it.
          </div>
        )}

        {canEdit && !isOwner && (
          <div className="mb-4 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-700">
            You have editor access to this shared document.
          </div>
        )}

        <input
          type="text"
          value={title}
          readOnly={!canEdit}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Untitled document"
          className="mb-6 w-full border-b border-slate-200 bg-transparent pb-4 text-3xl font-bold text-slate-900 outline-none placeholder:text-slate-400 focus:border-indigo-500"
        />

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50 p-3">
            <button
              type="button"
              disabled={!canEdit}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleBold().run()}
              className={`rounded-lg p-2 transition hover:bg-indigo-100 disabled:opacity-40 ${
                editor?.isActive("bold")
                  ? "bg-indigo-100 text-indigo-700"
                  : "text-slate-700"
              }`}
              title="Bold"
            >
              <Bold size={18} />
            </button>

            <button
              type="button"
              disabled={!canEdit}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              className={`rounded-lg p-2 transition hover:bg-indigo-100 disabled:opacity-40 ${
                editor?.isActive("italic")
                  ? "bg-indigo-100 text-indigo-700"
                  : "text-slate-700"
              }`}
              title="Italic"
            >
              <Italic size={18} />
            </button>

            <button
              type="button"
              disabled={!canEdit}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
              className={`rounded-lg p-2 transition hover:bg-indigo-100 disabled:opacity-40 ${
                editor?.isActive("underline")
                  ? "bg-indigo-100 text-indigo-700"
                  : "text-slate-700"
              }`}
              title="Underline"
            >
              <UnderlineIcon size={18} />
            </button>

            <div className="mx-1 h-6 border-l border-slate-300" />

            <button
              type="button"
              disabled={!canEdit}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                editor?.chain().focus().toggleHeading({ level: 2 }).run()
              }
              className={`rounded-lg p-2 transition hover:bg-indigo-100 disabled:opacity-40 ${
                editor?.isActive("heading", { level: 2 })
                  ? "bg-indigo-100 text-indigo-700"
                  : "text-slate-700"
              }`}
              title="Heading 2"
            >
              <Heading2 size={18} />
            </button>

            <button
              type="button"
              disabled={!canEdit}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              className={`rounded-lg p-2 transition hover:bg-indigo-100 disabled:opacity-40 ${
                editor?.isActive("bulletList")
                  ? "bg-indigo-100 text-indigo-700"
                  : "text-slate-700"
              }`}
              title="Bullet List"
            >
              <List size={18} />
            </button>

            <button
              type="button"
              disabled={!canEdit}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              className={`rounded-lg p-2 transition hover:bg-indigo-100 disabled:opacity-40 ${
                editor?.isActive("orderedList")
                  ? "bg-indigo-100 text-indigo-700"
                  : "text-slate-700"
              }`}
              title="Numbered List"
            >
              <ListOrdered size={18} />
            </button>
          </div>

          <EditorContent editor={editor} />
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        {message && (
          <p
            role="status"
            className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700"
          >
            {message}
          </p>
        )}

        {canEdit && (
          <p className="mt-4 text-xs text-slate-500">
            Remember to save your changes before leaving this page.
          </p>
        )}
      </div>

      {showShare && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-bold">Share document</h2>

              <button
                type="button"
                onClick={() => setShowShare(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                aria-label="Close share dialog"
              >
                <X size={20} />
              </button>
            </div>

            <label className="mb-2 block text-sm font-medium text-slate-700">
              Recipient's registered email
            </label>

            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="name@example.com"
              className="mb-4 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-indigo-500"
            />

            <label className="mb-2 block text-sm font-medium text-slate-700">
              Permission
            </label>

            <select
              value={permission}
              onChange={(e) => setPermission(e.target.value)}
              className="mb-5 w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-indigo-500"
            >
              <option value="viewer">Viewer — can read only</option>
              <option value="editor">Editor — can read and edit</option>
            </select>

            <button
              type="button"
              onClick={shareDocument}
              disabled={sharing || !recipientEmail.trim()}
              className="w-full rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {sharing ? "Sharing..." : "Share / Update permission"}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

export default function DocumentEditor() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-700">
          Loading editor...
        </div>
      }
    >
      <DocumentEditorContent />
    </Suspense>
  );
}

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiRequest, formatRelativeTime } from '../lib/api';
import { ApiEndpoint } from '../types';

interface ApisViewProps {
  onToast: (kind: 'success' | 'error' | 'info', message: string) => void;
}

interface EditorState {
  id: string | null;
  name: string;
  category: ApiEndpoint['category'];
  baseUrl: string;
  authType: 'none' | 'bearer' | 'header';
  headerName: string;
  apiKey: string;
  keepExistingKey: boolean;
  enabled: boolean;
}

const EMPTY_EDITOR: EditorState = {
  id: null,
  name: '',
  category: 'whatsapp',
  baseUrl: 'https://',
  authType: 'bearer',
  headerName: 'X-API-Key',
  apiKey: '',
  keepExistingKey: false,
  enabled: true,
};

const API_CATEGORY_LABELS: Record<ApiEndpoint['category'], string> = {
  general: 'General API',
  whatsapp: 'WhatsApp Cloud',
  webhook: 'Webhook',
  gateway: 'Gateway',
};

export const ApisView: React.FC<ApisViewProps> = ({ onToast }) => {
  const [apis, setApis] = useState<ApiEndpoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ apis: ApiEndpoint[] }>('/api/apis');
      setApis(res.apis);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load API endpoints.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openEdit = (item: ApiEndpoint) => {
    setEditor({
      id: item.id,
      name: item.name,
      category: item.category || 'general',
      baseUrl: item.baseUrl,
      authType: item.authType,
      headerName: item.headerName || 'X-API-Key',
      apiKey: '',
      keepExistingKey: item.hasKey,
      enabled: item.enabled,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    setSaving(true);
    try {
      if (editor.id) {
        const res = await apiRequest<{ api: ApiEndpoint }>(`/api/apis/${editor.id}`, {
          method: 'PATCH',
          body: {
            name: editor.name,
            category: editor.category,
            baseUrl: editor.baseUrl,
            authType: editor.authType,
            headerName: editor.headerName,
            apiKey: editor.keepExistingKey ? undefined : editor.apiKey,
            keepExistingKey: editor.keepExistingKey,
            enabled: editor.enabled,
          },
        });
        setApis((prev) => prev.map((a) => (a.id === res.api.id ? res.api : a)));
        onToast('success', `${res.api.name} updated.`);
      } else {
        const res = await apiRequest<{ api: ApiEndpoint }>('/api/apis', {
          method: 'POST',
          body: {
            name: editor.name,
            category: editor.category,
            baseUrl: editor.baseUrl,
            authType: editor.authType,
            headerName: editor.headerName,
            apiKey: editor.apiKey,
            enabled: editor.enabled,
          },
        });
        setApis((prev) => [res.api, ...prev]);
        onToast('success', `${res.api.name} added.`);
      }
      setEditor(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to save endpoint.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (item: ApiEndpoint) => {
    try {
      const res = await apiRequest<{ api: ApiEndpoint }>(`/api/apis/${item.id}`, {
        method: 'PATCH',
        body: { enabled: !item.enabled },
      });
      setApis((prev) => prev.map((a) => (a.id === res.api.id ? res.api : a)));
      onToast('info', `${res.api.name} ${res.api.enabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleTest = async (item: ApiEndpoint) => {
    setTestingId(item.id);
    try {
      const res = await apiRequest<{
        api: ApiEndpoint;
        status?: number;
        latencyMs?: number;
        error?: string;
      }>(`/api/apis/${item.id}/test`, { method: 'POST' });
      setApis((prev) => prev.map((a) => (a.id === res.api.id ? res.api : a)));
      if (res.error) {
        onToast('error', `${item.name}: ${res.error}`);
      } else {
        onToast('success', `${item.name} responded HTTP ${res.status} (${res.latencyMs} ms).`);
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Connectivity test failed.');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (item: ApiEndpoint) => {
    try {
      await apiRequest(`/api/apis/${item.id}`, { method: 'DELETE' });
      setApis((prev) => prev.filter((a) => a.id !== item.id));
      onToast('info', `${item.name} removed.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6 animate-velvora-enter">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#0F141E] dark:text-white">
            API Configuration
          </h1>
          <p className="mt-1 text-sm text-[#5C6575] dark:text-[#8E98AA]">
            Encrypted credential storage, WhatsApp/webhook diagnostics, and live reachability checks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditor({ ...EMPTY_EDITOR })}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#2451F5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D42CC] dark:bg-[#4C74FF] dark:hover:bg-[#3A63F5]"
        >
          <Plus className="h-4 w-4" />
          New endpoint
        </button>
      </section>

      {apis.length > 0 && (
        <section className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-[#E3E6EC] bg-white px-4 py-3 dark:border-[#222938] dark:bg-[#131822]">
            <div className="text-[11px] text-[#6E7787] dark:text-[#788296]">Total endpoints</div>
            <div className="mt-1 font-display text-lg font-semibold tabular-nums text-[#0F141E] dark:text-white">
              {apis.length}
            </div>
          </div>
          <div className="rounded-xl border border-[#E3E6EC] bg-white px-4 py-3 dark:border-[#222938] dark:bg-[#131822]">
            <div className="text-[11px] text-[#6E7787] dark:text-[#788296]">Reachable</div>
            <div className="mt-1 font-display text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
              {apis.filter((a) => a.lastStatus === 'reachable').length}
            </div>
          </div>
          <div className="rounded-xl border border-[#E3E6EC] bg-white px-4 py-3 dark:border-[#222938] dark:bg-[#131822]">
            <div className="text-[11px] text-[#6E7787] dark:text-[#788296]">Errors</div>
            <div className="mt-1 font-display text-lg font-semibold tabular-nums text-red-600 dark:text-red-400">
              {apis.filter((a) => a.lastStatus === 'error').length}
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-[#E8EBF1]/70 dark:bg-[#131822]" />
          ))}
        </div>
      ) : apis.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D3D8E3] bg-white px-6 py-14 text-center dark:border-[#283145] dark:bg-[#131822]">
          <KeyRound className="mx-auto h-8 w-8 text-[#8E98AA]" />
          <h2 className="mt-3 font-display text-base font-semibold text-[#0F141E] dark:text-white">
            No API endpoints configured
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-[#5C6575] dark:text-[#8E98AA]">
            Add a public HTTPS endpoint (for example, your own production API) to encrypt its key server-side and run live reachability checks.
          </p>
          <button
            type="button"
            onClick={() => setEditor({ ...EMPTY_EDITOR })}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2451F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D42CC] dark:bg-[#4C74FF]"
          >
            <Plus className="h-4 w-4" />
            Add first endpoint
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {apis.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-[#E3E6EC] bg-white p-5 dark:border-[#222938] dark:bg-[#131822]"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-base font-semibold text-[#0F141E] dark:text-white">
                      {item.name}
                    </h2>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                      <Globe className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-mono">{item.baseUrl}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggle(item)}
                    className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors ${
                      item.enabled
                        ? 'bg-[#2451F5]/10 text-[#2451F5] dark:bg-[#4C74FF]/15 dark:text-[#8FA8FF]'
                        : 'bg-[#EFF1F5] text-[#5C6575] dark:bg-[#1D2433] dark:text-[#8E98AA]'
                    }`}
                  >
                    {item.enabled ? 'Enabled' : 'Paused'}
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5C6575] dark:text-[#8E98AA]">
                  <span className="font-medium text-[#2451F5] dark:text-[#7899FF]">
                    {API_CATEGORY_LABELS[item.category || 'general']}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Auth: {item.authType === 'none' ? 'None' : item.authType === 'bearer' ? 'Bearer token' : item.headerName}
                  </span>
                  {item.hasKey && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.keyPreview}</span>
                    </>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2 text-xs">
                  {item.lastStatus === 'reachable' && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      HTTP {item.lastHttpCode} · {item.lastLatencyMs} ms
                    </span>
                  )}
                  {item.lastStatus === 'error' && (
                    <span className="inline-flex items-center gap-1.5 font-medium text-red-600 dark:text-red-400">
                      <XCircle className="h-3.5 w-3.5" />
                      {item.lastHttpCode ? `HTTP ${item.lastHttpCode}` : 'Unreachable'}
                    </span>
                  )}
                  {item.lastStatus === 'untested' && (
                    <span className="text-[#6E7787] dark:text-[#788296]">Not checked yet</span>
                  )}
                  {item.lastCheckedAt && (
                    <span className="tabular-nums text-[#6E7787] dark:text-[#788296]">
                      · {formatRelativeTime(item.lastCheckedAt)}
                    </span>
                  )}
                </div>
                {item.lastStatus === 'error' && item.lastError && (
                  <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">
                    {item.lastError}
                  </p>
                )}
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-[#ECEFF4] pt-4 dark:border-[#1F2636]">
                <button
                  type="button"
                  disabled={testingId === item.id}
                  onClick={() => handleTest(item)}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#E3E6EC] bg-[#F8F9FB] px-3 text-xs font-semibold text-[#0F141E] transition-colors hover:bg-[#EFF1F5] disabled:opacity-60 dark:border-[#283145] dark:bg-[#19202F] dark:text-[#F1F4F9] dark:hover:bg-[#222B3F]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${testingId === item.id ? 'animate-spin' : ''}`} />
                  {testingId === item.id ? 'Checking...' : 'Test connection'}
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#E3E6EC] text-[#5C6575] hover:bg-[#EFF1F5] dark:border-[#283145] dark:text-[#8E98AA] dark:hover:bg-[#1F2739]"
                  aria-label={`Edit ${item.name}`}
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-[#E3E6EC] text-red-600 hover:bg-red-50 dark:border-[#283145] dark:text-red-400 dark:hover:bg-red-950/30"
                  aria-label={`Delete ${item.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Mobile-friendly Bottom Sheet / Modal Editor */}
      {editor && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={() => setEditor(null)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#E3E6EC] bg-white p-6 shadow-2xl dark:border-[#222938] dark:bg-[#131822] sm:rounded-2xl"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#D5DAE3] dark:bg-[#2E374B] sm:hidden" />
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-[#0F141E] dark:text-white">
                {editor.id ? 'Edit API endpoint' : 'Add API endpoint'}
              </h2>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#5C6575] hover:bg-[#EFF1F5] dark:text-[#8E98AA] dark:hover:bg-[#1C2333]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Label
                </label>
                <input
                  type="text"
                  required
                  value={editor.name}
                  onChange={(e) => setEditor({ ...editor, name: e.target.value })}
                  placeholder="Production Gateway"
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Category
                </label>
                <select
                  value={editor.category}
                  onChange={(e) =>
                    setEditor({
                      ...editor,
                      category: e.target.value as EditorState['category'],
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                >
                  <option value="whatsapp">WhatsApp Cloud API</option>
                  <option value="webhook">Webhook Endpoint</option>
                  <option value="gateway">API Gateway</option>
                  <option value="general">General API</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Endpoint URL (HTTPS recommended)
                </label>
                <input
                  type="url"
                  required
                  value={editor.baseUrl}
                  onChange={(e) => setEditor({ ...editor, baseUrl: e.target.value })}
                  placeholder="https://api.example.com/v1/health"
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 font-mono text-xs text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                  Authentication scheme
                </label>
                <select
                  value={editor.authType}
                  onChange={(e) =>
                    setEditor({
                      ...editor,
                      authType: e.target.value as EditorState['authType'],
                    })
                  }
                  className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 text-sm text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                >
                  <option value="bearer">Bearer Token</option>
                  <option value="header">Custom Header</option>
                  <option value="none">No Authentication</option>
                </select>
              </div>

              {editor.authType === 'header' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                    Header name
                  </label>
                  <input
                    type="text"
                    required
                    value={editor.headerName}
                    onChange={(e) => setEditor({ ...editor, headerName: e.target.value })}
                    placeholder="X-API-Key"
                    className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 font-mono text-xs text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                  />
                </div>
              )}

              {editor.authType !== 'none' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#394253] dark:text-[#C5CCD9]">
                      API key or token
                    </label>
                    {editor.id && editor.keepExistingKey && (
                      <button
                        type="button"
                        onClick={() => setEditor({ ...editor, keepExistingKey: false })}
                        className="text-xs font-medium text-[#2451F5] hover:underline dark:text-[#6F90FF]"
                      >
                        Replace stored key
                      </button>
                    )}
                  </div>
                  {editor.id && editor.keepExistingKey ? (
                    <div className="rounded-xl border border-[#E3E6EC] bg-[#F8F9FB] px-3.5 py-3 text-xs text-[#5C6575] dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-[#8E98AA]">
                      Existing encrypted key preserved on server.
                    </div>
                  ) : (
                    <input
                      type="password"
                      value={editor.apiKey}
                      onChange={(e) => setEditor({ ...editor, apiKey: e.target.value })}
                      placeholder="Stored encrypted with AES-256-GCM"
                      className="min-h-[44px] w-full rounded-xl border border-[#D8DCE5] bg-white px-3.5 font-mono text-xs text-[#0F141E] focus:border-[#2451F5] focus:outline-none dark:border-[#252D3F] dark:bg-[#0E131D] dark:text-white"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="min-h-[44px] flex-1 rounded-xl border border-[#D8DCE5] text-xs font-semibold text-[#394253] hover:bg-[#EFF1F5] dark:border-[#283145] dark:text-[#C5CCD9] dark:hover:bg-[#1C2333]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] flex-1 rounded-xl bg-[#2451F5] text-xs font-semibold text-white hover:bg-[#1D42CC] disabled:opacity-60 dark:bg-[#4C74FF]"
              >
                {saving ? 'Saving...' : editor.id ? 'Save changes' : 'Add endpoint'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

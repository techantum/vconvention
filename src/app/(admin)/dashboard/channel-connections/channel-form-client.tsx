"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Toast } from "@/components/ui/toast";
import { setRouteState } from "@/lib/navigation/clean-route-state";
import { findCatalogChannel, OTA_CHANNEL_CATALOG } from "@/lib/ota/types";
import type { ChannelConnectionDTO } from "@/server/services/ota-channel-service";

type HotelOption = {
  id: string;
  name: string;
  code: string;
};

export function ChannelFormClient({
  mode,
  hotels,
  initialHotelId,
  initialConnection,
}: {
  mode: "create" | "edit";
  hotels: HotelOption[];
  initialHotelId: string;
  initialConnection: ChannelConnectionDTO | null;
}) {
  const router = useRouter();
  const isEdit = mode === "edit";
  const firstCatalog = OTA_CHANNEL_CATALOG[0];
  const [toastState, setToastState] = useState<{
    message: string;
    variant: "success" | "error";
  } | null>(null);

  const [formHotelId, setFormHotelId] = useState(
    initialConnection?.hotelId ?? initialHotelId ?? hotels[0]?.id ?? "",
  );
  const selectedHotelName =
    hotels.find((h) => h.id === formHotelId)?.name ?? hotels[0]?.name ?? "your hotel";
  const [formChannelCode, setFormChannelCode] = useState(
    initialConnection?.channelCode ?? firstCatalog.code,
  );
  const [formChannelName, setFormChannelName] = useState(
    initialConnection?.channelName ?? firstCatalog.name,
  );
  const [formExternalPropertyId, setFormExternalPropertyId] = useState(
    initialConnection?.externalPropertyId ?? "",
  );
  const [formChannexPropertyId, setFormChannexPropertyId] = useState(
    initialConnection?.channexPropertyId ?? "",
  );
  const [formApiKey, setFormApiKey] = useState("");
  const [formCommission, setFormCommission] = useState(
    initialConnection ? String(initialConnection.commissionPercent) : String(firstCatalog.defaultCommission),
  );
  const [formIsSyncEnabled, setFormIsSyncEnabled] = useState(
    initialConnection ? initialConnection.isSyncEnabled : true,
  );
  const [savingForm, setSavingForm] = useState(false);

  const [channexProps, setChannexProps] = useState<
    Array<{ id: string; title: string; currency: string; country: string }>
  >([]);
  const [loadingChannexProps, setLoadingChannexProps] = useState(false);
  const [creatingChannexProp, setCreatingChannexProp] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(isEdit);

  if (isEdit && !initialConnection) {
    return (
      <main className="flex-1 p-gutter-xl w-full max-w-full flex flex-col gap-gutter-lg">
        <div className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-md">
          <h1 className="font-page text-page-title text-on-surface">Channel Connection Not Found</h1>
          <p className="font-body text-body-md text-on-surface-muted">
            The requested OTA channel connection could not be found or you do not have access to it.
          </p>
          <div>
            <Button
              href="/dashboard/channel-connections"
              variant="secondary"
              className="cursor-pointer"
            >
              Back to Channel Connections
            </Button>
          </div>
        </div>
      </main>
    );
  }

  function handleChannelSelectChange(code: string) {
    setFormChannelCode(code);
    const catalog = findCatalogChannel(code);
    if (catalog) {
      setFormChannelName(catalog.name);
      setFormCommission(String(catalog.defaultCommission));
    }
  }

  async function handlePullChannexProperties() {
    setLoadingChannexProps(true);
    setNotice(null);
    try {
      const res = await fetch("/api/ota/channex/properties", { credentials: "same-origin" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to pull Channex properties.");
      }
      const list = json.data?.properties ?? [];
      setChannexProps(list);
      setNotice(
        list.length > 0
          ? `Found ${list.length} Channex propert${list.length === 1 ? "y" : "ies"}. Select one below to auto-fill.`
          : 'No properties found in Channex yet. Click "Auto-Create in Channex" to create one.',
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Failed to load Channex properties.");
    } finally {
      setLoadingChannexProps(false);
    }
  }

  async function handleAutoCreateChannexProperty() {
    const targetHotelId = initialConnection ? initialConnection.hotelId : formHotelId;
    if (!targetHotelId) return;
    setCreatingChannexProp(true);
    setNotice(null);
    try {
      const res = await fetch("/api/ota/channex/properties", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hotelId: targetHotelId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to create Channex property.");
      }
      const propId: string = json.data.propertyId;
      setFormChannexPropertyId(propId);
      if (!formExternalPropertyId.trim() || formChannelCode === "CHX") {
        setFormExternalPropertyId(propId);
      }
      setNotice(`${json.data.message} Property ID filled: ${propId}`);
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Failed to auto-create Channex property.",
      );
    } finally {
      setCreatingChannexProp(false);
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const targetHotelId = initialConnection ? initialConnection.hotelId : formHotelId;
    if (!targetHotelId) {
      setErrorMsg("Please select a hotel property.");
      return;
    }
    const parsedCommission = formCommission.trim() === "" ? NaN : Number(formCommission);
    if (!Number.isFinite(parsedCommission) || parsedCommission < 0 || parsedCommission > 100) {
      setErrorMsg("OTA Commission must be a valid percentage between 0% and 100%.");
      return;
    }

    setSavingForm(true);
    setErrorMsg(null);

    try {
      if (initialConnection) {
        const res = await fetch(`/api/ota/connections/${initialConnection.id}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            channelName: formChannelName,
            externalPropertyId: formExternalPropertyId,
            channexPropertyId: formChannexPropertyId || null,
            ...(formApiKey.trim() ? { apiKey: formApiKey.trim() } : {}),
            commissionPercent: parsedCommission,
            isSyncEnabled: formIsSyncEnabled,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to update channel connection.");
        }
        setToastState({
          message: `${formChannelName} configuration updated.`,
          variant: "success",
        });
      } else if (!showAdvanced && !formExternalPropertyId.trim()) {
        const res = await fetch("/api/ota/quick-connect", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: targetHotelId,
            channelCode: formChannelCode,
            channelName: formChannelName,
            commissionPercent: parsedCommission,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Automatic setup failed.");
        }
        const d = json.data;
        setToastState({
          message: `${formChannelName} connected & synced! ${d.mappedCount} room type(s) mapped and ${d.availabilityPushed} availability updates pushed.`,
          variant: "success",
        });
      } else {
        const res = await fetch("/api/ota/connections", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hotelId: targetHotelId,
            provider: "channex",
            channelCode: formChannelCode,
            channelName: formChannelName,
            externalPropertyId: formExternalPropertyId,
            channexPropertyId: formChannexPropertyId || null,
            apiKey: formApiKey.trim() || null,
            commissionPercent: parsedCommission,
            isSyncEnabled: formIsSyncEnabled,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json?.error?.message ?? "Failed to connect channel.");
        }
        const modeLabel =
          json.data?.connectionTest?.mode === "live" ? "Channex Live API" : "Channex Simulation";
        setToastState({
          message: `${formChannelName} connected via ${modeLabel}.`,
          variant: "success",
        });
      }

      setRouteState("channel-connections", { hotelId: targetHotelId });
      setTimeout(() => {
        router.push("/dashboard/channel-connections");
        router.refresh();
      }, 500);
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : "Could not save channel connection.",
      );
    } finally {
      setSavingForm(false);
    }
  }

  async function handleDeleteConnection() {
    if (!initialConnection) return;
    setSavingForm(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/ota/connections/${initialConnection.id}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message ?? "Failed to delete channel connection.");
      }
      setToastState({
        message: `${initialConnection.channelName} connection removed.`,
        variant: "success",
      });
      setRouteState("channel-connections", { hotelId: initialConnection.hotelId });
      setTimeout(() => {
        router.push("/dashboard/channel-connections");
        router.refresh();
      }, 500);
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : "Could not delete channel connection.",
      );
    } finally {
      setSavingForm(false);
    }
  }

  const backHref = "/dashboard/channel-connections";

  return (
    <main className="flex-1 p-gutter-xl w-full max-w-full flex flex-col gap-gutter-xl">
      <div className="flex flex-col gap-2">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface-muted hover:text-on-surface w-fit"
        >
          ← Back to Channel Connections
        </Link>
        <h1 className="font-page text-page-title text-on-surface">
          {initialConnection
            ? `Configure ${initialConnection.channelName}`
            : "Connect New OTA Channel (Channex)"}
        </h1>
        <p className="font-supporting text-supporting-sm text-on-surface-muted">
          Configure Channex property credentials, commission rate, and two-way inventory sync.
        </p>
      </div>

      <form
        onSubmit={handleFormSubmit}
        className="bg-surface-card border border-border rounded-card p-gutter-xl flex flex-col gap-gutter-lg"
      >
        {errorMsg ? (
          <div
            role="alert"
            className="px-gutter-md py-gutter-sm rounded-control border border-error/30 bg-error-container text-on-error-container text-xs font-medium flex items-center justify-between gap-2"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="cursor-pointer underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {!initialConnection && !showAdvanced ? (
          <div className="p-gutter-md rounded-control bg-primary-container/60 border border-primary/20">
            <p className="font-label text-label-md text-on-primary-container">
              1-Click Automatic Setup
            </p>
            <p className="font-supporting text-supporting-sm text-on-surface-muted mt-0.5">
              Just choose your hotel and click Connect — {selectedHotelName} will automatically
              create your hotel, room types, rates, and live room availability in Channex.
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          {!initialConnection && hotels.length > 1 ? (
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label htmlFor="ota-hotel-select" className="font-label text-label-md text-on-surface">
                Hotel Property
              </label>
              <Select
                id="ota-hotel-select"
                value={formHotelId}
                onChange={(e) => setFormHotelId(e.target.value)}
                wrapperClassName="relative w-full"
                className="w-full"
              >
                {hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.code})
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="ota-channel-select" className="font-label text-label-md text-on-surface">
              OTA Channel
            </label>
            <Select
              id="ota-channel-select"
              value={formChannelCode}
              disabled={Boolean(initialConnection)}
              onChange={(e) => handleChannelSelectChange(e.target.value)}
              wrapperClassName="relative w-full"
              className="w-full"
            >
              {OTA_CHANNEL_CATALOG.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="ota-commission" className="font-label text-label-md text-on-surface">
              OTA Commission (%) <span className="text-error">*</span>
            </label>
            <input
              id="ota-commission"
              type="text"
              inputMode="decimal"
              required
              value={formCommission}
              onChange={(e) => setFormCommission(e.target.value)}
              className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        {!initialConnection ? (
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="cursor-pointer font-supporting text-supporting-sm text-primary hover:underline"
            >
              {showAdvanced
                ? "Hide Advanced Settings (use 1-click auto setup)"
                : "Advanced Settings (enter custom Property ID / API key)"}
            </button>
          </div>
        ) : null}

        {showAdvanced || initialConnection ? (
          <div className="flex flex-col gap-gutter-md pt-gutter-md border-t border-border">
            <div className="p-gutter-md rounded-control bg-surface border border-border flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <p className="font-label text-label-md text-on-surface">
                    Channex Property ID Helper
                  </p>
                  <p className="font-supporting text-supporting-sm text-on-surface-muted">
                    Auto-create this hotel in Channex or pick an existing Channex property.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={loadingChannexProps}
                    onClick={handlePullChannexProperties}
                    className="cursor-pointer"
                  >
                    {loadingChannexProps ? "Loading..." : "Pick Existing"}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={creatingChannexProp}
                    onClick={handleAutoCreateChannexProperty}
                    className="cursor-pointer"
                  >
                    {creatingChannexProp ? "Creating..." : "Auto-Create in Channex"}
                  </Button>
                </div>
              </div>
              {channexProps.length > 0 ? (
                <Select
                  defaultValue=""
                  onChange={(e) => {
                    const pid = e.target.value;
                    if (!pid) return;
                    setFormChannexPropertyId(pid);
                    if (!formExternalPropertyId.trim() || formChannelCode === "CHX") {
                      setFormExternalPropertyId(pid);
                    }
                  }}
                  wrapperClassName="relative w-full"
                  className="h-9 w-full"
                >
                  <option value="">Select an existing Channex property...</option>
                  {channexProps.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.id})
                    </option>
                  ))}
                </Select>
              ) : null}
              {notice ? (
                <p className="font-supporting text-supporting-sm text-primary">{notice}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="ota-ext-prop-id" className="font-label text-label-md text-on-surface">
                  Channel Hotel ID <span className="text-error">*</span>
                </label>
                <input
                  id="ota-ext-prop-id"
                  type="text"
                  required={showAdvanced || Boolean(initialConnection)}
                  value={formExternalPropertyId}
                  onChange={(e) => setFormExternalPropertyId(e.target.value)}
                  placeholder={
                    findCatalogChannel(formChannelCode)?.propertyIdPlaceholder ?? "BDC-90418"
                  }
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="ota-channex-prop-id" className="font-label text-label-md text-on-surface">
                  Channex Property UUID (optional)
                </label>
                <input
                  id="ota-channex-prop-id"
                  type="text"
                  value={formChannexPropertyId}
                  onChange={(e) => setFormChannexPropertyId(e.target.value)}
                  placeholder="Leave blank to use Channel Hotel ID"
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex flex-col gap-1.5 md:col-span-2">
                <label htmlFor="ota-api-key" className="font-label text-label-md text-on-surface">
                  Channex API Key (optional — overrides server .env key)
                </label>
                <input
                  id="ota-api-key"
                  type="password"
                  value={formApiKey}
                  onChange={(e) => setFormApiKey(e.target.value)}
                  placeholder={
                    initialConnection?.hasApiKey
                      ? "•••••••• (stored encrypted — enter new key to rotate)"
                      : "Leave blank to use server CHANNEX_API_KEY"
                  }
                  className="h-10 px-gutter-md rounded-control bg-surface-card text-on-surface border border-border font-body text-body-md focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md p-gutter-lg rounded-control bg-surface border border-border">
          <div>
            <p className="font-label text-label-md text-on-surface">Two-Way Sync Status</p>
            <p className="font-supporting text-supporting-sm text-on-surface-muted">
              Disable to pause automatic rate &amp; inventory pushes to this OTA.
            </p>
          </div>
          <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={formIsSyncEnabled}
              onChange={(e) => setFormIsSyncEnabled(e.target.checked)}
              className="w-4 h-4 rounded border-border text-primary focus:ring-primary/30"
            />
            <span className="font-label text-label-md text-on-surface">
              {formIsSyncEnabled ? "Enabled (Live Sync)" : "Paused"}
            </span>
          </label>
        </div>

        <footer className="pt-gutter-md border-t border-border flex flex-wrap items-center justify-between gap-gutter-md">
          {initialConnection ? (
            confirmDelete ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="danger"
                  disabled={savingForm}
                  onClick={handleDeleteConnection}
                  className="cursor-pointer"
                >
                  {savingForm ? "Removing..." : "Confirm Remove"}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={savingForm}
                  onClick={() => setConfirmDelete(false)}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="danger"
                disabled={savingForm}
                onClick={() => setConfirmDelete(true)}
                className="cursor-pointer"
              >
                Remove Channel
              </Button>
            )
          ) : (
            <span />
          )}
          <div className="flex items-center gap-gutter-md">
            <Button href={backHref} variant="secondary" className="cursor-pointer">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={savingForm}
              className="cursor-pointer"
            >
              {savingForm
                ? "Connecting & Syncing..."
                : initialConnection
                  ? "Save Connection"
                  : showAdvanced
                    ? "Save Connection"
                    : "Connect & Sync Automatically"}
            </Button>
          </div>
        </footer>
      </form>
      {toastState ? (
        <Toast
          message={toastState.message}
          variant={toastState.variant}
          onDismiss={() => setToastState(null)}
        />
      ) : null}
    </main>
  );
}

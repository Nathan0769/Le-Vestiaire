import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import recap from "@/contracts/fixtures/recap.json";
import { useRecap } from "@/hooks/useRecap";

vi.mock("next-intl", () => ({ useLocale: () => "de" }));

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
const setup = () => {
  const client = new QueryClient();
  return renderHook(() => useRecap(), {
    wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
};

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("useRecap", () => {
  it("charge le récap dans la langue de la page", async () => {
    fetchMock.mockResolvedValue(json(recap));
    const { result } = setup();
    expect(result.current.isPending).toBe(true);
    await waitFor(() => expect(result.current.data?.phase).toBe("OPEN"));
    expect(fetchMock).toHaveBeenCalledWith("/api/recap/2026", expect.objectContaining({ headers: { "Accept-Language": "de" } }));
  });

  it.each(["BEFORE", "OPEN", "CLOSED"])("sans récap en %s : données lues, pas une erreur", async (phase) => {
    fetchMock.mockResolvedValue(json({ ...recap, phase, recap: null, share: null }));
    const { result } = setup();
    await waitFor(() => expect(result.current.data).toMatchObject({ phase, recap: null }));
    expect(result.current.error).toBeNull();
  });

  it("erreur : garde le code du serveur, sans relancer", async () => {
    fetchMock.mockResolvedValue(json({ error: "Pas prêt", code: "RECAP_NOT_READY" }, 503));
    const { result } = setup();
    await waitFor(() => expect(result.current.error?.code).toBe("RECAP_NOT_READY"));
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("crée puis retire le lien sans relire le récap", async () => {
    fetchMock.mockResolvedValueOnce(json({ ...recap, share: null }));
    const { result } = setup();
    await waitFor(() => expect(result.current.data).toBeDefined());
    fetchMock.mockResolvedValueOnce(json({ share: recap.share }));
    await act(() => result.current.saveShare.mutateAsync({ showUsername: false, showPlayer: true }));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ showUsername: false, showPlayer: true });
    await waitFor(() => expect(result.current.data?.share?.id).toBe(recap.share.id));
    fetchMock.mockResolvedValueOnce(json(null, 204));
    await act(() => result.current.revokeShare.mutateAsync());
    await waitFor(() => expect(result.current.data?.share).toBeNull());
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

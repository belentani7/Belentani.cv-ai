/** @jest-environment jsdom */
import React from "react";
import { act, render, cleanup } from "@testing-library/react";
import { HeroShaderCanvas, hexToNormalizedRgb } from "@/components/hero-shader-canvas";
import HeroShaderCompat from "@/components/HeroShader";

describe("HeroShaderCanvas & WebGL/Canvas2D/CSS fallback", () => {
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  const originalMatchMedia = window.matchMedia;
  const originalReadyState = Object.getOwnPropertyDescriptor(document, "readyState");
  const originalVisibilityState = Object.getOwnPropertyDescriptor(document, "visibilityState");
  const originalIdle = Object.getOwnPropertyDescriptor(window, "requestIdleCallback");
  const originalCancelIdle = Object.getOwnPropertyDescriptor(window, "cancelIdleCallback");

  function restoreProperty(target: object, key: string, descriptor: PropertyDescriptor | undefined) {
    if (descriptor) Object.defineProperty(target, key, descriptor);
    else Reflect.deleteProperty(target, key);
  }

  // Model the production scheduler rather than bypassing deferred initialization.
  function installIdleScheduler() {
    const queued = new Map<number, IdleRequestCallback>();
    let nextId = 0;
    const cancel = jest.fn((id: number) => { queued.delete(id); });
    Object.defineProperty(document, "readyState", { configurable: true, get: () => "complete" });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    Object.defineProperty(window, "requestIdleCallback", {
      configurable: true, writable: true,
      value: jest.fn((callback: IdleRequestCallback) => { const id = ++nextId; queued.set(id, callback); return id; }),
    });
    Object.defineProperty(window, "cancelIdleCallback", { configurable: true, writable: true, value: cancel });
    return {
      cancel,
      flush() {
        expect(queued.size).toBe(1);
        act(() => {
          const pending = Array.from(queued.values());
          queued.clear();
          for (const callback of pending) callback({ didTimeout: false, timeRemaining: () => 50 });
        });
      },
    };
  }

  afterEach(() => {
    cleanup();
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    window.matchMedia = originalMatchMedia;
    jest.restoreAllMocks();
    restoreProperty(document, "readyState", originalReadyState);
    restoreProperty(document, "visibilityState", originalVisibilityState);
    restoreProperty(window, "requestIdleCallback", originalIdle);
    restoreProperty(window, "cancelIdleCallback", originalCancelIdle);
  });

  function mockMatchMedia(reducedMotion: boolean) {
    window.matchMedia = jest.fn().mockImplementation((query: string) => ({
      matches: query.includes("prefers-reduced-motion") ? reducedMotion : false,
      media: query,
      onchange: null,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    }));
  }

  it("hexToNormalizedRgb convierte colores hexadecimales CANON de 6 dígitos y aplica fallback seguro", () => {
    expect(hexToNormalizedRgb("#05030a", [0, 0, 0])).toEqual([5 / 255, 3 / 255, 10 / 255]);
    expect(hexToNormalizedRgb("#ffffff", [0, 0, 0])).toEqual([1, 1, 1]);
    expect(hexToNormalizedRgb("invalido", [0.02, 0.012, 0.04])).toEqual([0.02, 0.012, 0.04]);
  });

  it("degrada limpiamente a modo CSS estático cuando ni WebGL ni Canvas 2D están disponibles", () => {
    mockMatchMedia(false);
    const scheduler = installIdleScheduler();
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue(null);

    const { container } = render(<HeroShaderCanvas />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute("data-render-mode")).toBe("css");
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled();
    scheduler.flush();
    expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalled();
    expect(root.getAttribute("data-render-mode")).toBe("css");
  });

  it("cancela el inicio diferido si el componente se desmonta antes del idle", () => {
    mockMatchMedia(false);
    const scheduler = installIdleScheduler();
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue(null);
    const { unmount } = render(<HeroShaderCanvas />);
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled();
    unmount();
    expect(scheduler.cancel).toHaveBeenCalledWith(1);
    expect(HTMLCanvasElement.prototype.getContext).not.toHaveBeenCalled();
  });

  it("usa fallback Canvas 2D y respeta prefers-reduced-motion dibujando un único fotograma sin bucle RAF", () => {
    mockMatchMedia(true);
    const scheduler = installIdleScheduler();
    const rafSpy = jest.spyOn(window, "requestAnimationFrame");
    const fakeGradient = { addColorStop: jest.fn() };
    const ctx2d = {
      fillStyle: "",
      fillRect: jest.fn(),
      createRadialGradient: jest.fn(() => fakeGradient),
    };

    HTMLCanvasElement.prototype.getContext = jest
      .fn()
      .mockImplementation((kind: string) => (kind === "2d" ? ctx2d : null));

    const { container } = render(<HeroShaderCanvas />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute("data-render-mode")).toBe("css");
    scheduler.flush();
    expect(root.getAttribute("data-render-mode")).toBe("canvas2d");
    expect(ctx2d.fillRect).toHaveBeenCalled();
    expect(rafSpy).not.toHaveBeenCalled();
  });

  it("no mantiene un bucle de render CPU cuando solo existe Canvas 2D", () => {
    mockMatchMedia(false);
    const scheduler = installIdleScheduler();
    const rafSpy = jest.spyOn(window, "requestAnimationFrame");
    const ctx2d = {
      fillStyle: "",
      fillRect: jest.fn(),
      createRadialGradient: jest.fn(() => ({ addColorStop: jest.fn() })),
    };
    HTMLCanvasElement.prototype.getContext = jest.fn().mockImplementation(
      (kind: string) => kind === "2d" ? ctx2d : null,
    );
    const { container } = render(<HeroShaderCanvas />);
    scheduler.flush();
    expect(container.firstElementChild?.getAttribute("data-render-mode")).toBe("canvas2d");
    expect(ctx2d.fillRect).toHaveBeenCalled();
    expect(rafSpy).not.toHaveBeenCalled();
  });

  it("inicializa el pipeline GLSL WebGL, pausa al ocultar pestaña y libera GPU al desmontar", () => {
    mockMatchMedia(false);
    const scheduler = installIdleScheduler();
    const deleteProgram = jest.fn();
    const deleteShader = jest.fn();
    const deleteBuffer = jest.fn();
    const drawArrays = jest.fn();

    const fakeGl = {
      VERTEX_SHADER: 0x8b31,
      FRAGMENT_SHADER: 0x8b30,
      COMPILE_STATUS: 0x8b81,
      LINK_STATUS: 0x8b82,
      ARRAY_BUFFER: 0x8892,
      STATIC_DRAW: 0x88e4,
      FLOAT: 0x1406,
      TRIANGLES: 0x0004,
      createShader: jest.fn(() => ({})),
      shaderSource: jest.fn(),
      compileShader: jest.fn(),
      getShaderParameter: jest.fn(() => true),
      getShaderInfoLog: jest.fn(() => ""),
      deleteShader,
      createProgram: jest.fn(() => ({})),
      attachShader: jest.fn(),
      linkProgram: jest.fn(),
      getProgramParameter: jest.fn(() => true),
      getProgramInfoLog: jest.fn(() => ""),
      deleteProgram,
      createBuffer: jest.fn(() => ({})),
      bindBuffer: jest.fn(),
      bufferData: jest.fn(),
      deleteBuffer,
      getAttribLocation: jest.fn(() => 0),
      enableVertexAttribArray: jest.fn(),
      vertexAttribPointer: jest.fn(),
      getUniformLocation: jest.fn(() => ({})),
      useProgram: jest.fn(),
      viewport: jest.fn(),
      uniform2f: jest.fn(),
      uniform1f: jest.fn(),
      uniform3f: jest.fn(),
      uniform3fv: jest.fn(),
      drawArrays,
    };

    let rafCallback: FrameRequestCallback | null = null;
    jest.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallback = cb;
      return 42;
    });
    const cancelSpy = jest.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    HTMLCanvasElement.prototype.getContext = jest
      .fn()
      .mockImplementation((kind: string) => (kind === "webgl" ? fakeGl : null));

    const { container, unmount } = render(<HeroShaderCompat />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute("data-render-mode")).toBe("css");
    scheduler.flush();
    expect(root.getAttribute("data-render-mode")).toBe("webgl");

    expect(rafCallback).not.toBeNull();
    act(() => { (rafCallback as unknown as FrameRequestCallback)(120); });
    expect(drawArrays).toHaveBeenCalledWith(fakeGl.TRIANGLES, 0, 3);

    // Simular pestaña oculta (Page Visibility API)
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(cancelSpy).toHaveBeenCalled();

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });

    unmount();
    expect(deleteBuffer).toHaveBeenCalled();
    expect(deleteProgram).toHaveBeenCalled();
  });
});

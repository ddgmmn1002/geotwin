// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";
import { fetchNearbyFacilities } from "./api/facilityApi";
import type { NearbyFacility } from "./types/Facility";
import type { SearchCenter, SearchRadius } from "./types/Search";

// API Mock
vi.mock("./api/facilityApi", () => ({
  fetchNearbyFacilities: vi.fn(),
}));

// 지도 Mock
vi.mock("./components/CesiumMap", () => ({
  CesiumMap: ({
    facilities,
    onSearchCenterChange,
    onRadiusChange,
  }: {
    facilities: NearbyFacility[];
    onSearchCenterChange: (center: SearchCenter) => void;
    onRadiusChange: (radius: SearchRadius) => void;
  }) => (
    <div>
      <button
        onClick={() =>
          onSearchCenterChange({
            longitude: 126.978,
            latitude: 37.5665,
          })
        }
      >
        A 지점 선택
      </button>

      <button
        onClick={() =>
          onSearchCenterChange({
            longitude: 126.985,
            latitude: 37.57,
          })
        }
      >
        B 지점 선택
      </button>

      <button onClick={() => onRadiusChange(300)}>300m</button>

      <button onClick={() => onRadiusChange(500)}>500m</button>

      <div data-testid="map-facilities">
        {facilities.map((facility) => facility.id).join(",")}
      </div>
    </div>
  ),
}));

// 시설 목록 Mock
vi.mock("./components/FacilityList", () => ({
  FacilityList: ({
    facilities,
    selectedFacilityId,
    onSelect,
    hasSearchCenter,
    isLoading,
    error,
  }: {
    facilities: NearbyFacility[];
    selectedFacilityId: number | null;
    onSelect: (id: number) => void;
    hasSearchCenter: boolean;
    isLoading: boolean;
    error: string | null;
  }) => (
    <div>
      <div data-testid="has-search-center">{String(hasSearchCenter)}</div>

      <div data-testid="loading">{String(isLoading)}</div>

      <div data-testid="facility-count">{facilities.length}</div>

      <div data-testid="selected-id">{selectedFacilityId ?? "없음"}</div>

      {error && <div role="alert">{error}</div>}

      {facilities.map((facility) => (
        <button key={facility.id} onClick={() => onSelect(facility.id)}>
          {facility.facilityNo}
        </button>
      ))}
    </div>
  ),
}));

// 시설 상세 정보 Mock
vi.mock("./components/FacilityDetail", () => ({
  FacilityDetail: ({ facility }: { facility?: NearbyFacility }) => (
    <div data-testid="facility-detail">{facility?.id ?? "없음"}</div>
  ),
}));

const fetchMock = vi.mocked(fetchNearbyFacilities);

// 테스트 데이터
const facilityA: NearbyFacility = {
  id: 1,
  facilityNo: "A 시설",
  facilityType: "1",
  longitude: 126.9785,
  latitude: 37.567,
  roadAddress: "A 시설 주소",
  availability: "Y",
  referenceDate: "2000-01-01",
  distanceMeters: 70.5,
};

const facilityB: NearbyFacility = {
  ...facilityA,
  id: 2,
  facilityNo: "B 시설",
  longitude: 126.9855,
  latitude: 37.5705,
  roadAddress: "B 시설 주소",
  distanceMeters: 85.2,
};

// 비동기 응답 시점을 직접 제어하기 위한 함수
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;

  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return { promise, resolve, reject };
}

describe("App 검색 상태 관리", () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("검색 위치 선택 전에는 API를 호출하지 않는다", () => {
    // When
    render(<App />);

    // Then
    expect(fetchMock).not.toHaveBeenCalled();

    expect(screen.getByTestId("has-search-center").textContent).toBe("false");

    expect(screen.getByTestId("loading").textContent).toBe("false");

    expect(screen.getByTestId("facility-count").textContent).toBe("0");

    expect(screen.getByTestId("facility-detail").textContent).toBe("없음");
  });

  it("지도 위치를 선택하면 검색하고 시설 상세 정보를 선택할 수 있다", async () => {
    // Given
    fetchMock.mockResolvedValueOnce([facilityA]);

    render(<App />);

    // When
    fireEvent.click(screen.getByRole("button", { name: "A 지점 선택" }));

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        longitude: 126.978,
        latitude: 37.5665,
        radiusMeters: 300,
      }),
      expect.any(AbortSignal),
    );

    const facilityButton = await screen.findByRole("button", {
      name: "A 시설",
    });

    expect(screen.getByTestId("map-facilities").textContent).toBe("1");

    expect(screen.getByTestId("loading").textContent).toBe("false");

    // 시설 선택
    fireEvent.click(facilityButton);

    expect(screen.getByTestId("selected-id").textContent).toBe("1");

    expect(screen.getByTestId("facility-detail").textContent).toBe("1");
  });

  it("반경 변경 시 기존 결과와 선택 상태를 초기화하고 재검색한다", async () => {
    // Given
    const pending = deferred<NearbyFacility[]>();

    fetchMock
      .mockResolvedValueOnce([facilityA])
      .mockReturnValueOnce(pending.promise);

    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "A 지점 선택" }));

    fireEvent.click(await screen.findByRole("button", { name: "A 시설" }));

    // When
    fireEvent.click(screen.getByRole("button", { name: "500m" }));

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(2);

    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        longitude: 126.978,
        latitude: 37.5665,
        radiusMeters: 500,
      }),
      expect.any(AbortSignal),
    );

    expect(screen.getByTestId("loading").textContent).toBe("true");

    expect(screen.getByTestId("facility-count").textContent).toBe("0");

    expect(screen.getByTestId("map-facilities").textContent).toBe("");

    expect(screen.getByTestId("selected-id").textContent).toBe("없음");

    expect(screen.getByTestId("facility-detail").textContent).toBe("없음");

    // 새로운 검색 응답 도착
    await act(async () => {
      pending.resolve([facilityB]);
    });

    expect(screen.getByRole("button", { name: "B 시설" })).toBeTruthy();

    expect(screen.getByTestId("map-facilities").textContent).toBe("2");

    expect(screen.getByTestId("loading").textContent).toBe("false");
  });

  it("현재 반경과 동일한 반경을 선택하면 재검색하지 않는다", async () => {
    // Given
    fetchMock.mockResolvedValueOnce([facilityA]);

    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "A 지점 선택" }));

    await screen.findByRole("button", { name: "A 시설" });

    // When
    fireEvent.click(screen.getByRole("button", { name: "300m" }));

    // Then
    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("button", { name: "A 시설" })).toBeTruthy();
  });

  it("새로운 검색 결과가 비어 있으면 이전 시설 정보가 남지 않는다", async () => {
    // Given
    fetchMock.mockResolvedValueOnce([facilityA]).mockResolvedValueOnce([]);

    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "A 지점 선택" }));

    fireEvent.click(await screen.findByRole("button", { name: "A 시설" }));

    // When
    fireEvent.click(screen.getByRole("button", { name: "B 지점 선택" }));

    // Then
    await waitFor(() => {
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });

    expect(screen.queryByRole("button", { name: "A 시설" })).toBeNull();

    expect(screen.getByTestId("facility-count").textContent).toBe("0");

    expect(screen.getByTestId("map-facilities").textContent).toBe("");

    expect(screen.getByTestId("facility-detail").textContent).toBe("없음");

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("API 오류를 표시하고 다음 검색에서 정상 복구한다", async () => {
    // Given
    fetchMock
      .mockRejectedValueOnce(new Error("서버 연결 실패"))
      .mockResolvedValueOnce([facilityB]);

    render(<App />);

    // When
    fireEvent.click(screen.getByRole("button", { name: "A 지점 선택" }));

    // Then
    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toBe("서버 연결 실패");

    expect(screen.getByTestId("loading").textContent).toBe("false");

    expect(screen.getByTestId("facility-count").textContent).toBe("0");

    // 새로운 검색
    fireEvent.click(screen.getByRole("button", { name: "B 지점 선택" }));

    await screen.findByRole("button", { name: "B 시설" });

    expect(screen.queryByRole("alert")).toBeNull();

    expect(screen.getByTestId("map-facilities").textContent).toBe("2");
  });

  it("이전 요청을 취소하고 늦게 도착한 이전 검색 결과를 무시한다", async () => {
    // Given
    const first = deferred<NearbyFacility[]>();
    const second = deferred<NearbyFacility[]>();

    fetchMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    render(<App />);

    // A 지점 검색
    fireEvent.click(screen.getByRole("button", { name: "A 지점 선택" }));

    const firstSignal = fetchMock.mock.calls[0][1];

    expect(firstSignal?.aborted).toBe(false);

    // B 지점 검색
    fireEvent.click(screen.getByRole("button", { name: "B 지점 선택" }));

    expect(fetchMock).toHaveBeenCalledTimes(2);

    const secondSignal = fetchMock.mock.calls[1][1];

    expect(firstSignal?.aborted).toBe(true);
    expect(secondSignal?.aborted).toBe(false);

    // B 응답이 먼저 도착
    await act(async () => {
      second.resolve([facilityB]);
    });

    expect(screen.getByRole("button", { name: "B 시설" })).toBeTruthy();

    // 취소된 A 응답이 뒤늦게 도착
    await act(async () => {
      first.resolve([facilityA]);
    });

    // 최신 결과 유지
    expect(screen.getByRole("button", { name: "B 시설" })).toBeTruthy();

    expect(screen.queryByRole("button", { name: "A 시설" })).toBeNull();

    expect(screen.getByTestId("map-facilities").textContent).toBe("2");

    expect(screen.getByTestId("loading").textContent).toBe("false");
  });

  it("이전 요청의 늦은 오류가 최신 검색 결과에 영향을 주지 않는다", async () => {
    // Given
    const first = deferred<NearbyFacility[]>();
    const second = deferred<NearbyFacility[]>();

    fetchMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "A 지점 선택" }));

    fireEvent.click(screen.getByRole("button", { name: "B 지점 선택" }));

    // B 검색 성공
    await act(async () => {
      second.resolve([facilityB]);
    });

    // 취소된 A 검색에서 오류 발생
    await act(async () => {
      first.reject(new Error("이전 요청 오류"));
    });

    // Then
    expect(screen.queryByRole("alert")).toBeNull();

    expect(screen.getByRole("button", { name: "B 시설" })).toBeTruthy();

    expect(screen.getByTestId("loading").textContent).toBe("false");
  });

  it("컴포넌트가 제거되면 진행 중인 요청을 취소한다", () => {
    // Given
    const pending = deferred<NearbyFacility[]>();

    fetchMock.mockReturnValueOnce(pending.promise);

    const { unmount } = render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "A 지점 선택" }));

    const signal = fetchMock.mock.calls[0][1];

    expect(signal?.aborted).toBe(false);

    // When
    unmount();

    // Then
    expect(signal?.aborted).toBe(true);
  });
});

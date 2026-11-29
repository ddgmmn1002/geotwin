import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchNearbyFacilities } from "./facilityApi";
import type { NearbyFacility } from "../types/Facility";
import type { NearbySearchParams } from "../types/Search";

describe("fetchNearbyFacilities", () => {
  const fetchMock = vi.fn<typeof fetch>();
  //fetch 함수 mock으로 가상 객체 만들기.

  const params: NearbySearchParams = {
    longitude: 126.978,
    latitude: 37.5665,
    radiusMeters: 300,
    referenceDate: "2000-01-01",
  }; // 가상의 서버 요청 데이터

  const facility: NearbyFacility = {
    id: 1,
    facilityNo: "TEST-001",
    facilityType: "1",
    longitude: 126.9785,
    latitude: 37.567,
    roadAddress: "테스트 주소",
    availability: "Y",
    referenceDate: "2000-01-01",
    distanceMeters: 70.5,
  }; //가상의 서버 응답 데이터

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    //mock 함수 초기화 및 fetch함수를 mock으로 외부 의존성을 교체. fetch를 호출하면 fetchMock이 호출되도록 함.
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    //교체 했던 fetch 함수를 원래대로 되돌림.
  });

  it.each([300, 500] as const)(
    "%im 검색 요청의 경로와 파라미터가 올바르다",
    async (radiusMeters) => {
      // Given
      fetchMock.mockResolvedValue(Response.json([facility]));

      // When
      const result = await fetchNearbyFacilities({
        ...params,
        radiusMeters,
      });

      // Then
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const [requestUrl] = fetchMock.mock.calls[0];

      const url = new URL(String(requestUrl), "http://localhost");

      expect(url.pathname).toBe("/api/facilities/nearby");
      expect(url.searchParams.get("longitude")).toBe("126.978");
      expect(url.searchParams.get("latitude")).toBe("37.5665");
      expect(url.searchParams.get("radiusMeters")).toBe(String(radiusMeters));

      expect(result).toEqual([facility]);
    },
  );

  it("검색된 시설이 없으면 빈 배열을 반환한다", async () => {
    // Given
    fetchMock.mockResolvedValue(Response.json([]));

    // When
    const result = await fetchNearbyFacilities(params);

    // Then
    expect(result).toEqual([]);
  });

  it.each([400, 500])(
    "HTTP %i 응답을 받으면 오류를 발생시킨다",
    async (status) => {
      // Given
      fetchMock.mockResolvedValue(Response.json([facility], { status }));

      // When & Then
      await expect(fetchNearbyFacilities(params)).rejects.toThrow(
        `HTTP ${status}`,
      );
    },
  );

  it.each([
    {
      name: "배열이 아닌 응답",
      data: facility,
    },
    {
      name: "null 시설",
      data: [null],
    },
    {
      name: "문자열 ID",
      data: [{ ...facility, id: "1" }],
    },
    {
      name: "문자열 경도",
      data: [{ ...facility, longitude: "126.9785" }],
    },
    {
      name: "문자열 위도",
      data: [{ ...facility, latitude: "37.5670" }],
    },
    {
      name: "문자열 거리",
      data: [{ ...facility, distanceMeters: "70.5" }],
    },
    {
      name: "null 거리",
      data: [{ ...facility, distanceMeters: null }],
    },
    {
      name: "누락된 거리",
      data: [{ ...facility, distanceMeters: undefined }],
    },
    {
      name: "정상 시설과 잘못된 시설이 섞인 응답",
      data: [facility, { ...facility, id: "2" }],
    },
  ])("$name은 오류를 발생시킨다", async ({ data }) => {
    // Given
    fetchMock.mockResolvedValue(Response.json(data));

    // When & Then
    await expect(fetchNearbyFacilities(params)).rejects.toThrow(
      "시설 검색 응답 형식이 올바르지 않습니다.",
    );
  });

  it("네트워크 연결 실패 시 오류를 전달한다", async () => {
    // Given
    const error = new TypeError("Failed to fetch");

    fetchMock.mockRejectedValue(error);

    // When & Then
    await expect(fetchNearbyFacilities(params)).rejects.toBe(error);
  });

  it("AbortSignal을 fetch에 전달한다", async () => {
    // Given
    const controller = new AbortController();

    fetchMock.mockResolvedValue(Response.json([facility]));

    // When
    await fetchNearbyFacilities(params, controller.signal);

    // Then
    expect(fetchMock).toHaveBeenCalledWith(expect.any(String), {
      signal: controller.signal,
    });
  });

  it("요청 취소 오류를 호출자에게 전달한다", async () => {
    // Given
    const error = new DOMException("Request aborted", "AbortError");

    fetchMock.mockRejectedValue(error);

    // When & Then
    await expect(fetchNearbyFacilities(params)).rejects.toBe(error);
  });
});

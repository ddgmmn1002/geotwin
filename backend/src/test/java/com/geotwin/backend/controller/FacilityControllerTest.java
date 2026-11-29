package com.geotwin.backend.controller;

import com.geotwin.backend.dto.NearbyFacilityResponse;
import com.geotwin.backend.service.FacilityService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(FacilityController.class)
class FacilityControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private FacilityService facilityService;

    private final LocalDate sampleDate =
            LocalDate.of(2000, 1, 1);

    @Test
    @DisplayName("반경 검색 요청 시 시설 정보를 JSON으로 반환한다")
    void findNearest() throws Exception {
        NearbyFacilityResponse facility =
                new NearbyFacilityResponse(
                        1L,
                        "TEST-001",
                        "1",
                        "테스트 도로명 주소",
                        "테스트 지번 주소",
                        37.5670,
                        126.9785,
                        "Y",
                        sampleDate,
                        70.5
                );

        when(facilityService.findNearest(
                126.9780, 37.5665, 300, sampleDate
        )).thenReturn(List.of(facility));

        mockMvc.perform(get("/api/facilities/nearby")
                        .param("longitude", "126.9780")
                        .param("latitude", "37.5665")
                        .param("radiusMeters", "300")
                        .param("referenceDate", sampleDate.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].facilityNo").value("TEST-001"))
                .andExpect(jsonPath("$[0].facilityType").value("1"))
                .andExpect(jsonPath("$[0].latitude").value(37.5670))
                .andExpect(jsonPath("$[0].longitude").value(126.9785))
                .andExpect(jsonPath("$[0].distanceMeters").value(70.5));

        verify(facilityService).findNearest(
                126.9780, 37.5665, 300, sampleDate
        );
    }

    @Test
    @DisplayName("반경 파라미터가 누락되면 HTTP 400을 반환한다")
    void missingRadius() throws Exception {

        mockMvc.perform(get("/api/facilities/nearby")
                        .param("longitude", "126.9780")
                        .param("latitude", "37.5665")
                        .param("referenceDate", sampleDate.toString()))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(facilityService);
    }

    @Test
    @DisplayName("경도에 숫자가 아닌 값을 입력하면 HTTP 400을 반환한다")
    void invalidParameterType() throws Exception {

        mockMvc.perform(get("/api/facilities/nearby")
                        .param("longitude", "abc")
                        .param("latitude", "37.5665")
                        .param("radiusMeters", "300")
                        .param("referenceDate", sampleDate.toString()))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(facilityService);
    }

    @Test
    @DisplayName("Service의 잘못된 요청 예외를 HTTP 400으로 반환한다")
    void badRequest() throws Exception {

        when(facilityService.findNearest(
                126.9780, 37.5665, 100, sampleDate
        )).thenThrow(new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Invalid coordinates or radius"
        ));

        mockMvc.perform(get("/api/facilities/nearby")
                        .param("longitude", "126.9780")
                        .param("latitude", "37.5665")
                        .param("radiusMeters", "100")
                        .param("referenceDate", sampleDate.toString()))
                .andExpect(status().isBadRequest());

        verify(facilityService).findNearest(
                126.9780, 37.5665, 100, sampleDate
        );
    }

    @Test
    @DisplayName("존재하지 않는 시설을 조회하면 HTTP 404를 반환한다")
    void facilityNotFound() throws Exception {
        when(facilityService.findById(999999L))
                .thenThrow(new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Facility not found"
                ));

        mockMvc.perform(get("/api/facilities/999999"))
                .andExpect(status().isNotFound());

        verify(facilityService).findById(999999L);
    }
}
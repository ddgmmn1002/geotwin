package com.geotwin.backend.service;

import com.geotwin.backend.dto.NearbyFacilityResponse;
import com.geotwin.backend.mapper.FacilityMapper;
import com.geotwin.backend.projection.NearbyFacilityProjection;
import com.geotwin.backend.repository.FacilityRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class FacilityServiceTest {

    @Mock
    private FacilityRepository facilityRepository;

    @Mock
    private FacilityMapper facilityMapper;

    @InjectMocks
    private FacilityService facilityService;

    private final LocalDate sampleDate =
            LocalDate.of(2024, 6, 15);

    @ParameterizedTest
    @ValueSource(doubles = {300, 500})
    @DisplayName("정상 검색 시 시설 정보가 올바르게 반환된다")
    void findNearest(double radiusMeters) {
        // Given
        NearbyFacilityProjection projection =
                mock(NearbyFacilityProjection.class);
        //projection은 인터페이스이며 구현 객체가 없어 mock으로 구성.

        when(projection.getId()).thenReturn(1L);
        when(projection.getFacilityNo()).thenReturn("TEST-001");
        when(projection.getFacilityType()).thenReturn("1");
        when(projection.getRoadAddress()).thenReturn("세종대로 110");
        when(projection.getLotAddress()).thenReturn("태평로1가 31");
        when(projection.getLatitude()).thenReturn(37.5670);
        when(projection.getLongitude()).thenReturn(126.9785);
        when(projection.getAvailability()).thenReturn("Y");
        when(projection.getReferenceDate()).thenReturn(sampleDate);
        when(projection.getDistanceMeters()).thenReturn(70.5);

        when(facilityRepository.findNearest(
                126.9780, 37.5665, radiusMeters, sampleDate
        )).thenReturn(List.of(projection));

        // When
        List<NearbyFacilityResponse> result =
                facilityService.findNearest(
                        126.9780, 37.5665,
                        radiusMeters, sampleDate
                );

        // Then
        assertEquals(1, result.size());

        NearbyFacilityResponse facility = result.get(0);

        assertEquals(1L, facility.id());
        assertEquals("TEST-001", facility.facilityNo());
        assertEquals("1", facility.facilityType());
        assertEquals("세종대로 110", facility.roadAddress());
        assertEquals("태평로1가 31", facility.lotAddress());
        assertEquals(37.5670, facility.latitude());
        assertEquals(126.9785, facility.longitude());
        assertEquals("Y", facility.availability());
        assertEquals(sampleDate, facility.referenceDate());
        assertEquals(70.5, facility.distanceMeters());

        verify(facilityRepository).findNearest(
                126.9780, 37.5665, radiusMeters, sampleDate
        );
    }

    @Test
    @DisplayName("검색 결과가 없으면 빈 리스트를 반환한다")
    void findNearestEmptyResult() {
        // Given
        when(facilityRepository.findNearest(
                0.0, 0.0, 300.0, sampleDate
        )).thenReturn(List.of());

        // When
        List<NearbyFacilityResponse> result =
                facilityService.findNearest(
                        0.0, 0.0, 300, sampleDate
                );

        // Then
        assertNotNull(result);
        assertTrue(result.isEmpty());

        verify(facilityRepository).findNearest(
                0.0, 0.0, 300.0, sampleDate
        );
    }

    @ParameterizedTest
    @ValueSource(doubles = {
            -181, 181,
            Double.NaN,
            Double.NEGATIVE_INFINITY,
            Double.POSITIVE_INFINITY
    })
    @DisplayName("잘못된 경도를 입력하면 검색을 차단한다")
    void invalidLongitude(double longitude) {
        var exception = assertThrows(
                ResponseStatusException.class,
                () -> facilityService.findNearest(
                        longitude, 37.5665, 300, sampleDate
                )
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                exception.getStatusCode()
        );

        verifyNoInteractions(facilityRepository);
    }

    @ParameterizedTest
    @ValueSource(doubles = {
            -91, 91,
            Double.NaN,
            Double.NEGATIVE_INFINITY,
            Double.POSITIVE_INFINITY
    })
    @DisplayName("잘못된 위도를 입력하면 검색을 차단한다")
    void invalidLatitude(double latitude) {
        var exception = assertThrows(
                ResponseStatusException.class,
                () -> facilityService.findNearest(
                        126.9780, latitude, 300, sampleDate
                )
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                exception.getStatusCode()
        );

        verifyNoInteractions(facilityRepository);
    }

    @ParameterizedTest
    @ValueSource(doubles = {
            -300, 0, 100, 301, 501,
            Double.NaN,
            Double.POSITIVE_INFINITY
    })
    @DisplayName("허용되지 않은 반경을 입력하면 검색을 차단한다")
    void invalidRadius(double radiusMeters) {
        var exception = assertThrows(
                ResponseStatusException.class,
                () -> facilityService.findNearest(
                        126.9780, 37.5665,
                        radiusMeters, sampleDate
                )
        );

        assertEquals(
                HttpStatus.BAD_REQUEST,
                exception.getStatusCode()
        );

        verifyNoInteractions(facilityRepository);
    }

    @Test
    @DisplayName("존재하지 않는 시설을 조회하면 404 예외가 발생한다")
    void facilityNotFound() {
        // Given
        Long id = 999999L;

        when(facilityRepository.findById(id))
                .thenReturn(Optional.empty());

        // When
        var exception = assertThrows(
                ResponseStatusException.class,
                () -> facilityService.findById(id)
        );

        // Then
        assertEquals(
                HttpStatus.NOT_FOUND,
                exception.getStatusCode()
        );

        verify(facilityRepository).findById(id);
        verifyNoInteractions(facilityMapper);
    }
}
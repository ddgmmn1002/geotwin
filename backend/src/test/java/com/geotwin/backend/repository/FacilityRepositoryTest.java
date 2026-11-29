package com.geotwin.backend.repository;

import com.geotwin.backend.projection.NearbyFacilityProjection;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class FacilityRepositoryTest {

    @Autowired
    private FacilityRepository facilityRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private static final double METERS_PER_DEGREE = 111319.490793;

    private final LocalDate sampleDate =
            LocalDate.of(2000, 1, 1);

    @BeforeEach
    void checkTestArea() {
        Long count = jdbcTemplate.queryForObject("""
                SELECT COUNT(*)
                FROM public.facilities
                WHERE ST_DWithin(
                    location,
                    ST_SetSRID(ST_MakePoint(0, 0), 4326)::geography,
                    1000
                )
                OR id BETWEEN -104 AND -101
                """, Long.class);

        assertEquals(0L, count,
                "테스트 영역 또는 테스트 ID에 기존 데이터가 존재합니다.");
    }
    //테스트 실행 전 기존 데이터 중에 테스트 영역에 해당되는게 있는지 확인
    private void insertFacility(long id, double distanceMeters) {
        double longitude = distanceMeters / METERS_PER_DEGREE;
        double latitude = 0.0;
        jdbcTemplate.update("""
                INSERT INTO public.facilities (
                    id,
                    facility_no,
                    facility_type,
                    latitude,
                    longitude,
                    reference_date,
                    location
                )
                VALUES (
                    ?, ?, ?, ?, ?, ?,
                    ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography
                )
                """,
                id,
                "TEST-" + id,
                "1",
                latitude,
                longitude,
                sampleDate,
                longitude,
                latitude
        );
    }
    //테스트용 가상 데이터 insert 메서드

    @Test
    @DisplayName("반경 내 가장 가까운 시설 3개를 거리순으로 반환한다")
    void findNearestFacilities() {
        // Given
        insertFacility(-101L, 250);
        insertFacility(-102L, 100);
        insertFacility(-103L, 50);
        insertFacility(-104L, 200);

        // When
        List<NearbyFacilityProjection> result =
                facilityRepository.findNearest(
                        0.0, 0.0, 300.0, sampleDate
                );

        // Then
        assertEquals(3, result.size());

        assertEquals(-103L, result.get(0).getId());
        assertEquals(-102L, result.get(1).getId());
        assertEquals(-104L, result.get(2).getId());

        assertEquals(50.0, result.get(0).getDistanceMeters(), 0.1);
        assertEquals(100.0, result.get(1).getDistanceMeters(), 0.1);
        assertEquals(200.0, result.get(2).getDistanceMeters(), 0.1);

        assertEquals("TEST--103", result.get(0).getFacilityNo());
        assertEquals("1", result.get(0).getFacilityType());
    }

    @Test
    @DisplayName("300m 반경 밖의 시설은 반환하지 않는다")
    void searchWithin300Meters() {
        // Given
        insertFacility(-101L, 299);
        insertFacility(-102L, 301);

        // When
        List<NearbyFacilityProjection> result =
                facilityRepository.findNearest(
                        0.0, 0.0, 300.0, sampleDate
                );

        // Then
        assertEquals(1, result.size());
        assertEquals(-101L, result.get(0).getId());
        assertEquals(299.0, result.get(0).getDistanceMeters(), 0.1);
    }

    @Test
    @DisplayName("500m 반경 안의 시설만 반환한다")
    void searchWithin500Meters() {
        // Given
        insertFacility(-101L, 301);
        insertFacility(-102L, 499);
        insertFacility(-103L, 501);

        // When
        List<NearbyFacilityProjection> result =
                facilityRepository.findNearest(
                        0.0, 0.0, 500.0, sampleDate
                );

        // Then
        assertEquals(2, result.size());

        assertEquals(-101L, result.get(0).getId());
        assertEquals(-102L, result.get(1).getId());

        assertEquals(301.0, result.get(0).getDistanceMeters(), 0.1);
        assertEquals(499.0, result.get(1).getDistanceMeters(), 0.1);
    }

    @Test
    @DisplayName("반경 내 시설이 없으면 빈 리스트를 반환한다")
    void findNoFacilities() {
        // Given
        insertFacility(-101L, 501);

        // When
        List<NearbyFacilityProjection> result =
                facilityRepository.findNearest(
                        0.0, 0.0, 500.0, sampleDate
                );

        // Then
        assertNotNull(result);
        assertTrue(result.isEmpty());
    }
}
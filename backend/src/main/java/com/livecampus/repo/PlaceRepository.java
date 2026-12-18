package com.livecampus.repo;

import com.livecampus.domain.Place;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlaceRepository extends JpaRepository<Place, Long> {
    List<Place> findByActiveTrueOrderByNameAsc();

    List<Place> findAllByOrderByNameAsc();

    Optional<Place> findByCameraKeyHash(String cameraKeyHash);

    Optional<Place> findFirstByNameIgnoreCase(String name);
}

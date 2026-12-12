package com.livecampus.repo;

import com.livecampus.domain.Shuttle;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ShuttleRepository extends JpaRepository<Shuttle, Long> {
    List<Shuttle> findAllByOrderByNameAsc();

    Optional<Shuttle> findByDriveToken(String driveToken);
}

package com.livecampus.repo;

import com.livecampus.domain.CampusEvent;
import com.livecampus.domain.User;
import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CampusEventRepository extends JpaRepository<CampusEvent, Long> {
    List<CampusEvent> findByStartsAtAfterOrderByStartsAtAsc(Instant after);

    @Modifying
    @Query("update CampusEvent e set e.createdBy = null where e.createdBy = :user")
    void detachCreator(@Param("user") User user);
}

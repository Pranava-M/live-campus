package com.livecampus.repo;

import com.livecampus.domain.LostItem;
import com.livecampus.domain.User;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface LostItemRepository extends JpaRepository<LostItem, Long> {
    List<LostItem> findAllByOrderByCreatedAtDesc();

    @Modifying
    @Query("update LostItem i set i.reporter = null where i.reporter = :user")
    void detachReporter(@Param("user") User user);
}

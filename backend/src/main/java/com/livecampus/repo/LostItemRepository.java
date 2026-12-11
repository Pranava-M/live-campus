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
    @Query("delete from LostItem i where i.reporter = :user")
    void deleteByReporter(@Param("user") User user);
}

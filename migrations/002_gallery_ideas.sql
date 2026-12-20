CREATE TABLE IF NOT EXISTS gallery_ideas (
  id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  title        VARCHAR(150)  NOT NULL,
  category     ENUM('manicura','pedicura','semipermanente','esculpidas','packs','otros')
               NOT NULL DEFAULT 'otros',
  description  VARCHAR(800)  NULL,
  image_path   VARCHAR(255)  NOT NULL,
  service_id   INT UNSIGNED  NULL,
  sort_order   INT           NOT NULL DEFAULT 0,
  is_active    TINYINT(1)    NOT NULL DEFAULT 1,
  created_at   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_gallery_ideas_active (is_active, sort_order),
  KEY idx_gallery_ideas_category (category),
  KEY idx_gallery_ideas_service (service_id),
  CONSTRAINT fk_gallery_ideas_service FOREIGN KEY (service_id)
    REFERENCES services (id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

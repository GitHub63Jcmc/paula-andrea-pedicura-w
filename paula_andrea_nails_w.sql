-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Servidor: localhost:3308
-- Tiempo de generación: 19-12-2026 a las 21:13:12
-- Versión del servidor: 10.4.32-MariaDB
-- Versión de PHP: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Base de datos: `paula_andrea_nails_w`
--

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `appointments`
--

CREATE TABLE `appointments` (
  `id` int(10) UNSIGNED NOT NULL,
  `client_id` int(10) UNSIGNED DEFAULT NULL,
  `start_at` datetime NOT NULL,
  `end_at` datetime NOT NULL,
  `status` enum('pendiente','confirmada','en_curso','completada','cancelada','no_presentada') NOT NULL DEFAULT 'pendiente',
  `source` enum('panel','web') NOT NULL DEFAULT 'panel',
  `notes` varchar(800) DEFAULT NULL,
  `total_price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `appointment_services`
--

CREATE TABLE `appointment_services` (
  `id` int(10) UNSIGNED NOT NULL,
  `appointment_id` int(10) UNSIGNED NOT NULL,
  `service_id` int(10) UNSIGNED DEFAULT NULL,
  `name` varchar(150) NOT NULL,
  `price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `vat_rate` decimal(5,2) NOT NULL DEFAULT 21.00,
  `duration_minutes` int(10) UNSIGNED NOT NULL DEFAULT 30,
  `qty` int(10) UNSIGNED NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `cash_sessions`
--

CREATE TABLE `cash_sessions` (
  `id` int(10) UNSIGNED NOT NULL,
  `business_date` date NOT NULL,
  `opening_float` decimal(10,2) NOT NULL DEFAULT 0.00,
  `counted_cash` decimal(10,2) NOT NULL DEFAULT 0.00,
  `expected_cash` decimal(10,2) NOT NULL DEFAULT 0.00,
  `cash_diff` decimal(10,2) NOT NULL DEFAULT 0.00,
  `ticket_count` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `total_sales` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_base` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_vat` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_cash` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_card` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total_bizum` decimal(10,2) NOT NULL DEFAULT 0.00,
  `notes` varchar(500) DEFAULT NULL,
  `closed_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `cash_sessions`
--

INSERT INTO `cash_sessions` (`id`, `business_date`, `opening_float`, `counted_cash`, `expected_cash`, `cash_diff`, `ticket_count`, `total_sales`, `total_base`, `total_vat`, `total_cash`, `total_card`, `total_bizum`, `notes`, `closed_at`) VALUES
(1, '2026-12-19', 0.00, 0.00, 0.00, 0.00, 0, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, '', '2026-12-19 19:57:51');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `categories`
--

CREATE TABLE `categories` (
  `id` int(10) UNSIGNED NOT NULL,
  `name` varchar(80) NOT NULL,
  `slug` varchar(40) NOT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `categories`
--

INSERT INTO `categories` (`id`, `name`, `slug`, `sort_order`) VALUES
(1, 'Manicura', 'manicura', 10),
(2, 'Pedicura', 'pedicura', 20),
(3, 'Packs y Tratamientos', 'packs', 30);

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `clients`
--

CREATE TABLE `clients` (
  `id` int(10) UNSIGNED NOT NULL,
  `name` varchar(120) NOT NULL,
  `phone` varchar(30) NOT NULL,
  `email` varchar(160) DEFAULT NULL,
  `allergies` varchar(500) DEFAULT NULL,
  `notes` varchar(800) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `gallery_ideas`
--

CREATE TABLE `gallery_ideas` (
  `id` int(10) UNSIGNED NOT NULL,
  `title` varchar(150) NOT NULL,
  `category` enum('manicura','pedicura','semipermanente','esculpidas','packs','otros') NOT NULL DEFAULT 'otros',
  `description` varchar(800) DEFAULT NULL,
  `image_path` varchar(255) NOT NULL,
  `service_id` int(10) UNSIGNED DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `inventory_categories`
--

CREATE TABLE `inventory_categories` (
  `id` int(10) UNSIGNED NOT NULL,
  `name` varchar(100) NOT NULL,
  `slug` varchar(50) NOT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `inventory_categories`
--

INSERT INTO `inventory_categories` (`id`, `name`, `slug`, `sort_order`, `created_at`) VALUES
(1, 'Esmaltes y acabados', 'esmaltes', 10, '2026-11-24 18:17:28'),
(2, 'Estructura de uña', 'estructura', 20, '2026-11-24 18:17:28'),
(3, 'Preparación y retirada', 'preparacion', 30, '2026-11-24 18:17:28'),
(4, 'Limas, herramientas y torno', 'herramientas', 40, '2026-11-24 18:17:28'),
(5, 'Pedicura y spa', 'pedicura', 50, '2026-11-24 18:17:28'),
(6, 'Higiene y desechables', 'higiene', 60, '2026-11-24 18:17:28'),
(7, 'Decoración y nail art', 'decoracion', 70, '2026-11-24 18:17:28');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `inventory_movements`
--

CREATE TABLE `inventory_movements` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `product_id` int(10) UNSIGNED NOT NULL,
  `movement_type` enum('entrada','salida_consumo','ajuste','recuento') NOT NULL,
  `source` enum('manual','venta','anulacion_venta') NOT NULL DEFAULT 'manual',
  `quantity` decimal(10,3) NOT NULL,
  `previous_stock` decimal(10,3) NOT NULL,
  `resulting_stock` decimal(10,3) NOT NULL,
  `unit` varchar(20) NOT NULL,
  `periodicity` enum('diario','semanal','mensual') NOT NULL,
  `reason` varchar(200) DEFAULT NULL,
  `notes` varchar(500) DEFAULT NULL,
  `sale_id` int(10) UNSIGNED DEFAULT NULL,
  `service_id` int(10) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `inventory_products`
--

CREATE TABLE `inventory_products` (
  `id` int(10) UNSIGNED NOT NULL,
  `category_id` int(10) UNSIGNED NOT NULL,
  `name` varchar(160) NOT NULL,
  `brand` varchar(100) DEFAULT NULL,
  `reference` varchar(100) DEFAULT NULL,
  `unit` varchar(20) NOT NULL DEFAULT 'unidad',
  `stock` decimal(10,3) NOT NULL DEFAULT 0.000,
  `stock_minimo` decimal(10,3) NOT NULL DEFAULT 0.000,
  `control_periodicity` enum('diario','semanal','mensual') NOT NULL DEFAULT 'semanal',
  `notes` varchar(500) DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ;

--
-- Volcado de datos para la tabla `inventory_products`
--

INSERT INTO `inventory_products` (`id`, `category_id`, `name`, `brand`, `reference`, `unit`, `stock`, `stock_minimo`, `control_periodicity`, `notes`, `active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Esmalte clásico OPI', 'OPI', 'Nail Lacquer 15 ml', 'bote', 24.000, 6.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(2, 1, 'Esmalte clásico Essie', 'Essie', 'Nail Polish 13,5 ml', 'bote', 18.000, 5.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(3, 1, 'Esmalte clásico Masglo', 'Masglo', 'Esmalte 14 ml', 'bote', 20.000, 6.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(4, 1, 'Esmalte semipermanente CND Shellac', 'CND', 'Shellac 7,3 ml', 'bote', 16.000, 4.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(5, 1, 'Esmalte semipermanente Semilac', 'Semilac', 'UV Gel Polish 7 ml', 'bote', 30.000, 8.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(6, 1, 'Esmalte semipermanente Kodi', 'Kodi Professional', 'Gel Polish 7 ml', 'bote', 26.000, 8.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(7, 1, 'Esmalte semipermanente Andreia', 'Andreia', 'Gel Polish 10,5 ml', 'bote', 22.000, 6.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(8, 1, 'Base coat OPI Natural Nail', 'OPI', 'Natural Nail Base Coat', 'bote', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(9, 1, 'Base rubber Semilac', 'Semilac', 'Rubber Base 7 ml', 'bote', 10.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(10, 1, 'Base niveladora Kodi', 'Kodi Professional', 'Base Leveling 15 ml', 'bote', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(11, 1, 'Top coat brillo CND', 'CND', 'Shellac Top Coat', 'bote', 12.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(12, 1, 'Top coat brillo Semilac', 'Semilac', 'Top Coat No Wipe', 'bote', 14.000, 4.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(13, 1, 'Top coat mate Semilac', 'Semilac', 'Matte Top Coat', 'bote', 7.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(14, 1, 'Top coat rubber Kodi', 'Kodi Professional', 'Rubber Top Coat', 'bote', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(15, 1, 'Fortalecedor OPI Nail Envy', 'OPI', 'Nail Envy 15 ml', 'bote', 4.000, 1.000, 'mensual', 'Tratamiento fortalecedor', 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(16, 1, 'Base tratamiento Andreia', 'Andreia', 'Base Treatment 10 ml', 'bote', 5.000, 2.000, 'mensual', 'Base endurecedora', 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(17, 1, 'Esmalte cat eye Semilac', 'Semilac', 'Cat Eye 7 ml', 'bote', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(18, 2, 'Tips media luna 100 uds', 'Kodi Professional', 'Tips Natural 100 uds', 'caja', 12.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(19, 2, 'Tips cuadrados 500 uds', 'Kodi Professional', 'Tips Square 500 uds', 'caja', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(20, 2, 'Dual forms 120 uds', 'Kodi Professional', 'Dual Forms 120 uds', 'caja', 10.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(21, 2, 'Moldes esculturales 50 uds', 'Andreia', 'Moldes reutilizables 50 uds', 'pack', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(22, 2, 'Gel constructor transparente 30 ml', 'Andreia', 'Gel Constructor 30 ml', 'bote', 8.000, 2.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(23, 2, 'Builder gel camuflaje 30 ml', 'Kodi Professional', 'Builder Gel Camouflage', 'bote', 6.000, 2.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(24, 2, 'Polygel 30 ml', 'Kodi Professional', 'Polygel 30 ml', 'bote', 6.000, 2.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(25, 2, 'Polvo acrílico transparente 250 g', 'Kodi Professional', 'Acrylic Powder Clear', 'bote', 5.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(26, 2, 'Polvo acrílico rosa 250 g', 'Kodi Professional', 'Acrylic Powder Cover Pink', 'bote', 5.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(27, 2, 'Monómero 240 ml', 'Kodi Professional', 'Monomer 240 ml', 'bote', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(28, 2, 'Malla de fibra de vidrio', 'Andreia', 'Fibra de vidrio', 'rollo', 4.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(29, 2, 'Gel constructor blanco 30 ml', 'Kodi Professional', 'Builder Gel White', 'bote', 4.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(30, 2, 'Adhesivo para tips 3 g', 'Kodi Professional', 'Nail Glue 3 g', 'bote', 10.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(31, 3, 'Deshidratador 200 ml', 'Semilac', 'Nail Dehydrator', 'bote', 10.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(32, 3, 'Primer sin ácido 15 ml', 'Kodi Professional', 'Primer Acid Free', 'bote', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(33, 3, 'Primer con ácido 15 ml', 'Kodi Professional', 'Primer Acid', 'bote', 4.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(34, 3, 'Acetona pura', 'Andreia', 'Garrafa 5 L', 'ml', 5000.000, 1000.000, 'semanal', 'Control por mililitros', 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(35, 3, 'Quitaesmalte sin acetona 1 L', 'Andreia', 'Quitaesmalte 1000 ml', 'bote', 4.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(36, 3, 'Cleaner / limpiador de capas 250 ml', 'Semilac', 'Cleaner 250 ml', 'bote', 10.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(37, 3, 'Aceite de cutícula', 'CND', 'Solar Oil 68 ml', 'bote', 12.000, 4.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(38, 3, 'Bálsamo de cutícula 15 ml', 'Andreia', 'Cuticle Balm', 'bote', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(39, 3, 'Gel removedor de semipermanente 30 ml', 'Semilac', 'Gel Remover', 'bote', 5.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(40, 3, 'Alcohol isopropílico', 'Genérico', 'IPA 99 % garrafa 5 L', 'ml', 3000.000, 500.000, 'mensual', 'Control por mililitros', 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(41, 3, 'Ablandador de cutículas 15 ml', 'Andreia', 'Cuticle Softener', 'bote', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(42, 3, 'Protector de piel 15 ml', 'Kodi Professional', 'Skin Protect', 'bote', 5.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(43, 3, 'Papel de aluminio', 'Genérico', 'Rollo 30 m', 'rollo', 6.000, 2.000, 'mensual', 'Para retirada de semipermanente', 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(44, 4, 'Lima 180/240', 'Genérico', 'Lima media negra', 'unidad', 120.000, 30.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(45, 4, 'Lima 100/180', 'Genérico', 'Lima gruesa', 'unidad', 100.000, 25.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(46, 4, 'Buffer 240', 'Genérico', 'Lima pulidora', 'unidad', 80.000, 20.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(47, 4, 'Taco pulidor 100/180', 'Genérico', 'Taco pulidor', 'unidad', 30.000, 10.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(48, 4, 'Lima de cristal', 'Genérico', 'Lima reutilizable', 'unidad', 20.000, 6.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(49, 4, 'Palitos de naranjo', 'Genérico', 'Pack 100 uds', 'pack', 10.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 23:55:50'),
(50, 4, 'Cepillo quitapolvo', 'Genérico', 'Cepillo de nail art', 'unidad', 12.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(51, 4, 'Fresas de cerámica', 'Genérico', 'Recambio de torno', 'unidad', 15.000, 5.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(52, 4, 'Fresas de diamante', 'Genérico', 'Recambio de torno', 'unidad', 12.000, 4.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(53, 4, 'Brocha para polvo', 'Genérico', 'Brocha abanico', 'unidad', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(54, 4, 'Pincel de gel/acrílico', 'Kodi Professional', 'Pincel profesional', 'unidad', 10.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(55, 4, 'Cortaúñas profesional', 'Genérico', 'Acero inoxidable', 'unidad', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(56, 4, 'Alicate de cutícula', 'Genérico', 'Acero inoxidable', 'unidad', 5.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(57, 4, 'Empujador de cutícula', 'Genérico', 'Empujador metálico', 'unidad', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(58, 4, 'Separadores de dedos', 'Genérico', 'Par', 'par', 24.000, 6.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(59, 4, 'Dappen de cristal', 'Genérico', 'Vaso para acrílico', 'unidad', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(60, 5, 'Exfoliante de pies 500 ml', 'Andreia', 'Exfoliante 500 ml', 'bote', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(61, 5, 'Mascarilla hidratante de pies 250 ml', 'Andreia', 'Mascarilla 250 ml', 'bote', 7.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(62, 5, 'Crema de pedicura 500 ml', 'Andreia', 'Crema 500 ml', 'bote', 10.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(63, 5, 'Sales de baño de pies', 'Genérico', 'Sales 1 kg', 'kg', 3.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(64, 5, 'Callicida / gel de durezas 15 ml', 'Genérico', 'Callicida', 'bote', 5.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(65, 5, 'Lima de pedicura desechable', 'Genérico', 'Lima gruesa pedicura', 'unidad', 30.000, 8.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(66, 5, 'Piedra pómez', 'Genérico', 'Piedra pómez', 'unidad', 10.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(67, 5, 'Parafina hidratante', 'Genérico', 'Parafina 1 kg', 'kg', 2.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-26 22:54:26'),
(68, 5, 'Bolsas de parafina', 'Genérico', 'Pack 100 uds', 'pack', 5.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(69, 5, 'Aceite de masaje para pies 250 ml', 'Genérico', 'Aceite 250 ml', 'bote', 4.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(70, 5, 'Fundas de spa desechables', 'Genérico', 'Pack 50 uds', 'pack', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(71, 6, 'Guantes de nitrilo', 'Genérico', 'Caja 100 uds', 'caja', 10.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(72, 6, 'Gasas / celulosa sin pelusa', 'Genérico', 'Pack 500 uds', 'pack', 12.000, 4.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(73, 6, 'Mascarillas quirúrgicas', 'Genérico', 'Caja 50 uds', 'caja', 6.000, 2.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(74, 6, 'Gel desinfectante de manos 500 ml', 'Genérico', 'Gel hidroalcohólico', 'bote', 8.000, 2.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(75, 6, 'Desinfectante de superficies 1 L', 'Genérico', 'Desinfectante', 'bote', 6.000, 2.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(76, 6, 'Desinfectante de instrumentos 1 L', 'Genérico', 'Desinfectante', 'bote', 5.000, 2.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(77, 6, 'Bolsas higiénicas para residuos', 'Genérico', 'Pack 100 uds', 'pack', 8.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(78, 6, 'Toallitas desinfectantes', 'Genérico', 'Pack 100 uds', 'pack', 8.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(79, 6, 'Papel de manos', 'Genérico', 'Pack', 'pack', 10.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(80, 6, 'Algodón en rollo', 'Genérico', 'Rollo 500 g', 'rollo', 10.000, 3.000, 'semanal', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(81, 6, 'Film transparente', 'Genérico', 'Rollo', 'rollo', 5.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(82, 7, 'Purpurina / glitter', 'Semilac', 'Glitter 10 g', 'bote', 12.000, 4.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(83, 7, 'Strass / cristales', 'Genérico', 'Pack mixto', 'pack', 10.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(84, 7, 'Stickers nail art', 'Genérico', 'Hoja de diseños', 'unidad', 30.000, 8.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-12-19 20:43:50'),
(85, 7, 'Cintas de líneas nail art', 'Genérico', 'Rollo', 'rollo', 8.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(86, 7, 'Flores secas para nail art', 'Genérico', 'Pack', 'pack', 5.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(87, 7, 'Pincel de nail art fino', 'Genérico', 'Pincel fino', 'unidad', 10.000, 3.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(88, 7, 'Imanes para efecto cat eye', 'Semilac', 'Imán', 'unidad', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(89, 7, 'Polvo efecto espejo', 'Semilac', 'Mirror Powder', 'bote', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(90, 7, 'Set de esmaltes acrílicos nail art', 'Genérico', '12 colores', 'set', 4.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(91, 7, 'Pegamento para pedrería', 'Genérico', 'Glue 3 g', 'bote', 6.000, 2.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(92, 7, 'Cinta de doble cara para tips', 'Genérico', 'Rollo', 'rollo', 4.000, 1.000, 'mensual', NULL, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `sales`
--

CREATE TABLE `sales` (
  `id` int(10) UNSIGNED NOT NULL,
  `ticket_number` varchar(20) NOT NULL,
  `client_id` int(10) UNSIGNED DEFAULT NULL,
  `client_name` varchar(120) NOT NULL DEFAULT 'Cliente de paso',
  `appointment_id` int(10) UNSIGNED DEFAULT NULL,
  `subtotal` decimal(10,2) NOT NULL DEFAULT 0.00,
  `discount_type` enum('none','percent','amount') NOT NULL DEFAULT 'none',
  `discount_value` decimal(10,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(10,2) NOT NULL DEFAULT 0.00,
  `base_total` decimal(10,2) NOT NULL DEFAULT 0.00,
  `vat_total` decimal(10,2) NOT NULL DEFAULT 0.00,
  `total` decimal(10,2) NOT NULL DEFAULT 0.00,
  `cash_received` decimal(10,2) NOT NULL DEFAULT 0.00,
  `change_due` decimal(10,2) NOT NULL DEFAULT 0.00,
  `status` enum('emitida','anulada') NOT NULL DEFAULT 'emitida',
  `notes` varchar(500) DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `cancelled_reason` varchar(300) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `sale_items`
--

CREATE TABLE `sale_items` (
  `id` int(10) UNSIGNED NOT NULL,
  `sale_id` int(10) UNSIGNED NOT NULL,
  `service_id` int(10) UNSIGNED DEFAULT NULL,
  `description` varchar(200) NOT NULL,
  `qty` int(10) UNSIGNED NOT NULL DEFAULT 1,
  `unit_price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `vat_rate` decimal(5,2) NOT NULL DEFAULT 21.00,
  `line_gross` decimal(10,2) NOT NULL DEFAULT 0.00,
  `discount_share` decimal(10,2) NOT NULL DEFAULT 0.00,
  `line_base` decimal(10,2) NOT NULL DEFAULT 0.00,
  `line_vat` decimal(10,2) NOT NULL DEFAULT 0.00,
  `line_total` decimal(10,2) NOT NULL DEFAULT 0.00
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `sale_payments`
--

CREATE TABLE `sale_payments` (
  `id` int(10) UNSIGNED NOT NULL,
  `sale_id` int(10) UNSIGNED NOT NULL,
  `method` enum('efectivo','tarjeta','bizum') NOT NULL,
  `amount` decimal(10,2) NOT NULL DEFAULT 0.00
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `services`
--

CREATE TABLE `services` (
  `id` int(10) UNSIGNED NOT NULL,
  `category_id` int(10) UNSIGNED NOT NULL,
  `name` varchar(150) NOT NULL,
  `description` varchar(400) DEFAULT NULL,
  `price` decimal(10,2) NOT NULL DEFAULT 0.00,
  `duration_minutes` int(10) UNSIGNED NOT NULL DEFAULT 30,
  `vat_rate` decimal(5,2) NOT NULL DEFAULT 21.00,
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ;

--
-- Volcado de datos para la tabla `services`
--

INSERT INTO `services` (`id`, `category_id`, `name`, `description`, `price`, `duration_minutes`, `vat_rate`, `active`, `created_at`, `updated_at`) VALUES
(1, 1, 'Manicura clásica / exprés', 'Limado, cutícula y esmaltado tradicional', 15.00, 30, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(2, 1, 'Manicura semipermanente', 'Esmaltado gel UV/LED de larga duración', 22.00, 45, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(3, 1, 'Manicura con refuerzo / Nivelación con base rubber', 'Refuerzo de la uña natural con base rubber', 28.00, 60, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(4, 1, 'Uñas esculpidas en acrílico o gel (primera puesta)', 'Extensión y esculpido de uñas, primera puesta', 42.00, 90, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(5, 1, 'Relleno de uñas esculpidas', 'Mantenimiento en acrílico, gel o polygel', 32.00, 75, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(6, 1, 'Retirada de semipermanente o acrílico + hidratación', 'Retirada técnica con tratamiento hidratante', 12.00, 30, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(7, 1, 'Decoración / Nail Art', 'Diseño decorativo por uña o diseño completo', 5.00, 15, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(8, 2, 'Pedicura exprés', 'Corte, limado y esmaltado normal', 20.00, 30, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(9, 2, 'Pedicura semipermanente', 'Pedicura completa con esmaltado gel UV/LED', 28.00, 45, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(10, 2, 'Pedicura spa completa', 'Exfoliación, durezas, mascarilla, masaje y esmaltado', 35.00, 60, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(11, 2, 'Pedicura spa + esmaltado semipermanente', 'Pedicura spa completa con esmaltado semipermanente', 40.00, 75, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(12, 2, 'Reconstrucción de uña del pie', 'Reconstrucción estética en gel o acrílico', 15.00, 30, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(13, 3, 'Tratamiento de parafina hidratante', 'Parafina hidratante para manos o pies', 14.00, 20, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(14, 3, 'Pack Manicura + Pedicura tradicional', 'Sesión combinada de manicura y pedicura clásicas', 32.00, 60, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(15, 3, 'Pack Manicura + Pedicura semipermanente', 'Sesión combinada con esmaltado semipermanente', 45.00, 90, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28'),
(16, 3, 'Bono 3 sesiones Manicura Semipermanente', 'Bono de tres sesiones de manicura semipermanente (45 min/sesión)', 58.00, 45, 21.00, 1, '2026-11-24 18:17:28', '2026-11-24 18:17:28');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `service_inventory_consumption`
--

CREATE TABLE `service_inventory_consumption` (
  `id` int(10) UNSIGNED NOT NULL,
  `service_id` int(10) UNSIGNED NOT NULL,
  `product_id` int(10) UNSIGNED NOT NULL,
  `quantity` decimal(10,3) NOT NULL DEFAULT 1.000,
  `notes` varchar(300) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ;

--
-- Volcado de datos para la tabla `service_inventory_consumption`
--

INSERT INTO `service_inventory_consumption` (`id`, `service_id`, `product_id`, `quantity`, `notes`, `created_at`, `updated_at`) VALUES
(1, 1, 1, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(2, 1, 8, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(3, 1, 11, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(4, 1, 37, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(5, 1, 44, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(6, 1, 49, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(7, 1, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(8, 1, 72, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(9, 1, 36, 0.010, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(10, 2, 5, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(11, 2, 9, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(12, 2, 12, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(13, 2, 31, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(14, 2, 36, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(15, 2, 44, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(16, 2, 45, 0.500, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(17, 2, 46, 0.500, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(18, 2, 49, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(19, 2, 37, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(20, 2, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(21, 2, 72, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(22, 2, 34, 10.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(23, 3, 9, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(24, 3, 12, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(25, 3, 36, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(26, 3, 44, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(27, 3, 46, 0.500, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(28, 3, 37, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(29, 3, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(30, 4, 18, 0.100, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(31, 4, 22, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(32, 4, 23, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(33, 4, 24, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(34, 4, 25, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(35, 4, 26, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(36, 4, 27, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(37, 4, 32, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(38, 4, 31, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(39, 4, 45, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(40, 4, 44, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(41, 4, 46, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(42, 4, 14, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(43, 4, 36, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(44, 4, 71, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(45, 4, 51, 0.200, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(46, 5, 22, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(47, 5, 23, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(48, 5, 26, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(49, 5, 27, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(50, 5, 32, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(51, 5, 45, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(52, 5, 46, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(53, 5, 14, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(54, 5, 71, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(55, 5, 51, 0.200, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(56, 6, 34, 30.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(57, 6, 39, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(58, 6, 44, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(59, 6, 46, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(60, 6, 37, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(61, 6, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(62, 6, 72, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(63, 6, 43, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(64, 7, 82, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(65, 7, 83, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(66, 7, 84, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(67, 7, 71, 0.010, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(68, 8, 3, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(69, 8, 8, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(70, 8, 11, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(71, 8, 65, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(72, 8, 37, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(73, 8, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(74, 8, 72, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(75, 9, 5, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(76, 9, 9, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(77, 9, 12, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(78, 9, 31, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(79, 9, 36, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(80, 9, 65, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(81, 9, 46, 0.500, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(82, 9, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(83, 9, 72, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(84, 9, 34, 10.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(85, 10, 60, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(86, 10, 61, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(87, 10, 62, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(88, 10, 63, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(89, 10, 69, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(90, 10, 65, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(91, 10, 66, 0.100, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(92, 10, 64, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(93, 10, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(94, 10, 72, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(95, 10, 70, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(96, 10, 3, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(97, 10, 8, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(98, 10, 11, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(99, 11, 60, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(100, 11, 61, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(101, 11, 62, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(102, 11, 63, 0.050, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(103, 11, 69, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(104, 11, 65, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(105, 11, 66, 0.100, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(106, 11, 64, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(107, 11, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(108, 11, 72, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(109, 11, 70, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(110, 11, 5, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(111, 11, 9, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(112, 11, 12, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(113, 11, 31, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(114, 11, 36, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(115, 11, 34, 10.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(116, 12, 22, 0.030, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(117, 12, 25, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(118, 12, 27, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(119, 12, 32, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(120, 12, 18, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(121, 12, 45, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(122, 12, 46, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(123, 12, 14, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(124, 12, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(125, 13, 67, 0.100, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(126, 13, 68, 0.010, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(127, 13, 62, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(128, 13, 71, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(129, 13, 70, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(130, 14, 1, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(131, 14, 8, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(132, 14, 11, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(133, 14, 3, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(134, 14, 37, 0.060, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(135, 14, 44, 2.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(136, 14, 49, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(137, 14, 65, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(138, 14, 71, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(139, 14, 72, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(140, 14, 36, 0.010, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(141, 15, 5, 0.080, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(142, 15, 9, 0.060, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(143, 15, 12, 0.060, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(144, 15, 31, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(145, 15, 36, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(146, 15, 44, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(147, 15, 45, 0.500, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(148, 15, 46, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(149, 15, 49, 0.020, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(150, 15, 37, 0.060, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(151, 15, 71, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(152, 15, 72, 0.040, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(153, 15, 65, 1.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29'),
(154, 15, 34, 20.000, NULL, '2026-11-24 18:17:29', '2026-11-24 18:17:29');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `settings`
--

CREATE TABLE `settings` (
  `setting_key` varchar(60) NOT NULL,
  `setting_value` varchar(500) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Volcado de datos para la tabla `settings`
--

INSERT INTO `settings` (`setting_key`, `setting_value`) VALUES
('closed_dates', ''),
('closed_weekdays', ''),
('closing_time', '20:30'),
('default_vat', '21'),
('opening_time', '09:30'),
('salon_address', ''),
('salon_email', ''),
('salon_name', 'Paula Andrea Nails & Spa'),
('salon_nif', ''),
('salon_phone', ''),
('ticket_footer', 'Gracias por confiar en Paula Andrea Nails & Spa');

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `ticket_sequences`
--

CREATE TABLE `ticket_sequences` (
  `year` int(10) UNSIGNED NOT NULL,
  `last_number` int(10) UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Índices para tablas volcadas
--

--
-- Indices de la tabla `appointments`
--
ALTER TABLE `appointments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_appointments_start` (`start_at`),
  ADD KEY `idx_appointments_status` (`status`),
  ADD KEY `idx_appointments_client` (`client_id`),
  ADD KEY `idx_appointments_source` (`source`);

--
-- Indices de la tabla `appointment_services`
--
ALTER TABLE `appointment_services`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_appt_services_appointment` (`appointment_id`),
  ADD KEY `fk_appt_services_service` (`service_id`);

--
-- Indices de la tabla `cash_sessions`
--
ALTER TABLE `cash_sessions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_cash_sessions_date` (`business_date`);

--
-- Indices de la tabla `categories`
--
ALTER TABLE `categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_categories_slug` (`slug`);

--
-- Indices de la tabla `clients`
--
ALTER TABLE `clients`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_clients_phone` (`phone`),
  ADD KEY `idx_clients_name` (`name`);

--
-- Indices de la tabla `gallery_ideas`
--
ALTER TABLE `gallery_ideas`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_gallery_ideas_active` (`is_active`,`sort_order`),
  ADD KEY `idx_gallery_ideas_category` (`category`),
  ADD KEY `idx_gallery_ideas_service` (`service_id`);

--
-- Indices de la tabla `inventory_categories`
--
ALTER TABLE `inventory_categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_inventory_categories_slug` (`slug`);

--
-- Indices de la tabla `inventory_movements`
--
ALTER TABLE `inventory_movements`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_inventory_movements_sale` (`sale_id`,`source`,`product_id`),
  ADD KEY `idx_inventory_movements_product` (`product_id`,`created_at`),
  ADD KEY `idx_inventory_movements_type` (`movement_type`),
  ADD KEY `idx_inventory_movements_created` (`created_at`),
  ADD KEY `idx_inventory_movements_sale` (`sale_id`),
  ADD KEY `fk_inventory_movements_service` (`service_id`);

--
-- Indices de la tabla `inventory_products`
--
ALTER TABLE `inventory_products`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_inventory_products_category` (`category_id`),
  ADD KEY `idx_inventory_products_periodicity` (`control_periodicity`),
  ADD KEY `idx_inventory_products_active` (`active`);

--
-- Indices de la tabla `sales`
--
ALTER TABLE `sales`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_sales_ticket` (`ticket_number`),
  ADD KEY `idx_sales_created` (`created_at`),
  ADD KEY `idx_sales_status` (`status`),
  ADD KEY `idx_sales_client` (`client_id`),
  ADD KEY `idx_sales_appointment` (`appointment_id`);

--
-- Indices de la tabla `sale_items`
--
ALTER TABLE `sale_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_sale_items_sale` (`sale_id`),
  ADD KEY `idx_sale_items_service` (`service_id`);

--
-- Indices de la tabla `sale_payments`
--
ALTER TABLE `sale_payments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_sale_payments_sale` (`sale_id`),
  ADD KEY `idx_sale_payments_method` (`method`);

--
-- Indices de la tabla `services`
--
ALTER TABLE `services`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_services_category` (`category_id`),
  ADD KEY `idx_services_active` (`active`);

--
-- Indices de la tabla `service_inventory_consumption`
--
ALTER TABLE `service_inventory_consumption`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_service_inventory_consumption` (`service_id`,`product_id`),
  ADD KEY `idx_service_consumption_product` (`product_id`);

--
-- Indices de la tabla `settings`
--
ALTER TABLE `settings`
  ADD PRIMARY KEY (`setting_key`);

--
-- Indices de la tabla `ticket_sequences`
--
ALTER TABLE `ticket_sequences`
  ADD PRIMARY KEY (`year`);

--
-- AUTO_INCREMENT de las tablas volcadas
--

--
-- AUTO_INCREMENT de la tabla `appointments`
--
ALTER TABLE `appointments`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `appointment_services`
--
ALTER TABLE `appointment_services`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `cash_sessions`
--
ALTER TABLE `cash_sessions`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- AUTO_INCREMENT de la tabla `categories`
--
ALTER TABLE `categories`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT de la tabla `clients`
--
ALTER TABLE `clients`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `gallery_ideas`
--
ALTER TABLE `gallery_ideas`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `inventory_categories`
--
ALTER TABLE `inventory_categories`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT de la tabla `inventory_movements`
--
ALTER TABLE `inventory_movements`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `inventory_products`
--
ALTER TABLE `inventory_products`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `sales`
--
ALTER TABLE `sales`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `sale_items`
--
ALTER TABLE `sale_items`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `sale_payments`
--
ALTER TABLE `sale_payments`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `services`
--
ALTER TABLE `services`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `service_inventory_consumption`
--
ALTER TABLE `service_inventory_consumption`
  MODIFY `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- Restricciones para tablas volcadas
--

--
-- Filtros para la tabla `appointments`
--
ALTER TABLE `appointments`
  ADD CONSTRAINT `fk_appointments_client` FOREIGN KEY (`client_id`) REFERENCES `clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `appointment_services`
--
ALTER TABLE `appointment_services`
  ADD CONSTRAINT `fk_appt_services_appointment` FOREIGN KEY (`appointment_id`) REFERENCES `appointments` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_appt_services_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `gallery_ideas`
--
ALTER TABLE `gallery_ideas`
  ADD CONSTRAINT `fk_gallery_ideas_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `inventory_movements`
--
ALTER TABLE `inventory_movements`
  ADD CONSTRAINT `fk_inventory_movements_product` FOREIGN KEY (`product_id`) REFERENCES `inventory_products` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_inventory_movements_sale` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_inventory_movements_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `inventory_products`
--
ALTER TABLE `inventory_products`
  ADD CONSTRAINT `fk_inventory_products_category` FOREIGN KEY (`category_id`) REFERENCES `inventory_categories` (`id`) ON UPDATE CASCADE;

--
-- Filtros para la tabla `sales`
--
ALTER TABLE `sales`
  ADD CONSTRAINT `fk_sales_appointment` FOREIGN KEY (`appointment_id`) REFERENCES `appointments` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_sales_client` FOREIGN KEY (`client_id`) REFERENCES `clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `sale_items`
--
ALTER TABLE `sale_items`
  ADD CONSTRAINT `fk_sale_items_sale` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_sale_items_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `sale_payments`
--
ALTER TABLE `sale_payments`
  ADD CONSTRAINT `fk_sale_payments_sale` FOREIGN KEY (`sale_id`) REFERENCES `sales` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `services`
--
ALTER TABLE `services`
  ADD CONSTRAINT `fk_services_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON UPDATE CASCADE;

--
-- Filtros para la tabla `service_inventory_consumption`
--
ALTER TABLE `service_inventory_consumption`
  ADD CONSTRAINT `fk_service_consumption_product` FOREIGN KEY (`product_id`) REFERENCES `inventory_products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_service_consumption_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;

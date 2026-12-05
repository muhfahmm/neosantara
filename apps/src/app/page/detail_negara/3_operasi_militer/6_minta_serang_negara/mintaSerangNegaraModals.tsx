import React, { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Coins, ArrowUp, Swords } from "lucide-react";
import { CAPITALS_DATA, COUNTRIES_DATA } from "@/app/page/map_system/map-data";
import { majorCities as MAJOR_CITIES_DATA } from "@/app/page/map_system/mapDataAssets";
import RootInfoModalHeader from "@/app/page/root_modals_design_menu/RootInfoModalHeader";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getLocalizedCountryName } from '@/app/logic/countryNameLogic';

type AttackTargetCity = {
	cityId: string;
	name: string;
	isCapital: boolean;
};

type CityMapEntry = {
	country: string;
	capital: string;
	iso: string;
	is_major_city?: boolean;
	is_capital?: boolean;
};

interface MintaSerangNegaraModalProps {
	isOpen: boolean;
	countryName?: string | null;
	isPuppet?: boolean;
	onClose: () => void;
	onConfirm: (targetCountryName: string, targetCity: AttackTargetCity, paymentAmount: number) => void;
}

export default function MintaSerangNegaraModal({
	isOpen,
	countryName,
	isPuppet = false,
	onClose,
	onConfirm,
}: MintaSerangNegaraModalProps) {
	const { t, language } = useLanguage();
	const targetCountryDisplayName = countryName
		? getLocalizedCountryName(countryName, language)
		: t("detail_negara_ai.geopolitics.ally");
	const [selectedCountry, setSelectedCountry] = useState<string>("");
	const [selectedCityId, setSelectedCityId] = useState<string>("");
	const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
	const [paymentAmount, setPaymentAmount] = useState<number>(0);
	const dropdownRef = useRef<HTMLDivElement>(null);

	// Dapatkan daftar negara terurut dan filter out target/penyerang yang sama serta negara yang dianeksasi
	const countryList = useMemo(() => {
		const annexedStore = (typeof window !== 'undefined' ? (window as any).neosantara_annexed_countries : {}) || {};

		return [...COUNTRIES_DATA]
			.filter((c) => {
				const cNorm = (c.country || "").toLowerCase().trim();
				const targetNorm = (countryName || "").toLowerCase().trim();
				if (cNorm === targetNorm) return false;

				const raw = String(c.country || '').trim();
				const clean = cNorm.replace(/[^a-z0-9]/g, '');
				const iso = String(c.iso || '').toLowerCase().trim();

				if (annexedStore[raw] || annexedStore[cNorm] || (clean && annexedStore[clean])) return false;
				if (iso && (annexedStore[iso] || annexedStore[`iso_${iso}`])) return false;

				return true;
			})
			.map((country) => ({
				...country,
				displayName: getLocalizedCountryName(country.iso || country.country, language),
			}))
			.sort((a, b) => a.displayName.localeCompare(b.displayName, language));
	}, [countryName, language]);

	const targetCities = useMemo(() => {
		if (!selectedCountry) return [];

		const cityOwners = (typeof window !== 'undefined' ? (window as Window & {
			neosantara_city_owner?: Record<string, { ownerCountry?: string }>;
		}).neosantara_city_owner : {}) || {};
		const normalizeKey = (value: unknown) => String(value || '')
			.normalize('NFD')
			.replace(/[\u0300-\u036f]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]/g, '');
		const cities = [
			...(CAPITALS_DATA as CityMapEntry[]),
			...(MAJOR_CITIES_DATA as CityMapEntry[]),
		];
		const seen = new Set<string>();

		return cities
			.filter(city => {
				if (!city.iso || !city.capital) return false;
				const cityId = `${city.iso.toLowerCase()}:${normalizeKey(city.capital)}`;
				if (seen.has(cityId)) return false;
				seen.add(cityId);
				const currentOwner = cityOwners[cityId]?.ownerCountry || city.country;
				return normalizeKey(currentOwner) === normalizeKey(selectedCountry);
			})
			.map(city => ({
				cityId: `${city.iso.toLowerCase()}:${normalizeKey(city.capital)}`,
				name: city.capital,
				isCapital: Boolean(city.is_capital ?? !city.is_major_city),
			}))
			.sort((a, b) => Number(b.isCapital) - Number(a.isCapital) || a.name.localeCompare(b.name, 'id'));
	}, [selectedCountry]);

	// Inisialisasi pilihan default saat modal dibuka & reset jika negara terpilih sudah dianeksasi
	useEffect(() => {
		if (isOpen) {
			if (countryList.length > 0) {
				if (!selectedCountry || !countryList.some((c) => c.country === selectedCountry)) {
					setSelectedCountry(countryList[0].country);
				}
			} else {
				setSelectedCountry("");
			}
			setSelectedCityId("");
			setPaymentAmount(0);
			setIsDropdownOpen(false);
		}
	}, [isOpen, countryList]);

	useEffect(() => {
		if (!targetCities.some(city => city.cityId === selectedCityId)) {
			setSelectedCityId(targetCities[0]?.cityId || "");
		}
	}, [targetCities, selectedCityId]);

	// Close dropdown when clicking outside
	useEffect(() => {
		const handleClickOutside = (e: MouseEvent) => {
			if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
				setIsDropdownOpen(false);
			}
		};
		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, []);

	if (!isOpen) return null;

	const selectedData = countryList.find((c) => c.country === selectedCountry) || countryList[0] || null;

	// Kalkulasi peluang kesuksesan sederhana berdasarkan jumlah pembayaran
	const successRate = isPuppet ? 100 : Math.min(100, Math.floor((paymentAmount / 100000) * 100));

	const handleAddMoney = (amount: number) => {
		setPaymentAmount((prev) => Math.max(0, prev + amount));
	};

	const renderFlag = (iso?: string, name?: string) => {
		if (!iso || iso.length !== 2) {
			return <span className="w-6 h-4 rounded-sm bg-root-canvas border border-root-accent/20 flex items-center justify-center text-[9px]">🏳️</span>;
		}
		return (
			<img
				src={`/images/flags/${iso.toLowerCase()}.png`}
				alt={name || iso}
				className="w-6 h-4 rounded-sm object-cover border border-root-accent/20 shadow-sm shrink-0"
				onError={(e) => {
					(e.target as HTMLImageElement).src = "/images/flags/un.png";
				}}
			/>
		);
	};

	const modalContent = (
		<div className="fixed inset-0 z-[9999] flex items-center justify-center pt-[100px] sm:pt-[110px] lg:pt-[115px] pb-[16px] sm:pb-[20px] lg:pb-[20px] px-4 sm:px-8 pointer-events-none">
			<div className="modal-responsive-shell bg-root-surface border border-root-accent/30 rounded-2xl overflow-hidden flex flex-col relative font-sans pointer-events-auto shadow-2xl">

				<RootInfoModalHeader
					title={t("detail_negara_ai.military.requestAttackTitle")}
					titleId="request-attack-title"
					icon={<Swords />}
					size="standard"
					centerContent={
						<p className="text-[10px] sm:text-xs text-root-subtle font-semibold">
							{t("detail_negara_ai.military.militaryDiplomacyTarget", {
								country: targetCountryDisplayName,
							})}
						</p>
					}
				/>

				{/* Body */}
				<div className="flex-1 min-h-0 bg-root-surface relative z-10 p-4 sm:p-6 lg:p-8 flex flex-col gap-4 overflow-y-auto custom-scrollbar">

					{/* Info Banner */}
					<div className="p-3 sm:p-4 rounded-xl bg-root-canvas border border-root-accent/20 shrink-0">
						<p className="text-[11px] sm:text-xs text-root-text leading-relaxed">
							{t("detail_negara_ai.military.requestAttackPrompt", {
								country: targetCountryDisplayName,
							})}
						</p>
					</div>

					{/* Row: Dropdown Negara + Input Pembayaran */}
					<div className="grid grid-cols-1 lg:grid-cols-2 gap-3 shrink-0">

						{/* Dropdown Negara */}
						<div>
							<label className="block text-[10px] sm:text-xs font-black text-root-accent uppercase tracking-wider mb-2">
								{t("detail_negara_ai.geopolitics.targetCountry")}
							</label>
							<div className="relative" ref={dropdownRef}>
								<button
									type="button"
									onClick={() => setIsDropdownOpen(!isDropdownOpen)}
									className="w-full h-11 bg-root-canvas hover:bg-root-accent/5 border border-root-accent/40 hover:border-root-accent rounded-xl px-3 flex items-center justify-between text-white transition-all cursor-pointer"
								>
									<div className="flex items-center gap-2.5 truncate">
										{renderFlag(
											selectedData?.iso,
											selectedData?.displayName
										)}
										<span className="font-sans font-bold text-xs sm:text-sm tracking-wide truncate text-root-text">
											{selectedData
												? selectedData.displayName
												: t("detail_negara_ai.military.selectCountry")}
										</span>
									</div>
									<ChevronDown className={`w-4 h-4 text-root-accent transition-transform duration-200 shrink-0 ${isDropdownOpen ? 'rotate-180' : ''}`} />
								</button>

								{/* Dropdown menu */}
								{isDropdownOpen && (
									<div className="absolute left-0 right-0 top-full mt-1 max-h-56 overflow-y-auto bg-root-canvas border border-root-accent/40 rounded-xl shadow-2xl z-50 divide-y divide-root-accent/10 custom-scrollbar">
										{countryList.map((c) => (
											<button
												key={c.country}
												type="button"
												onClick={() => {
													setSelectedCountry(c.country);
													setIsDropdownOpen(false);
												}}
												className={`w-full px-3 py-2 flex items-center gap-3 text-left hover:bg-root-accent/10 transition-colors text-xs font-bold text-root-text cursor-pointer ${
													selectedCountry === c.country ? 'bg-root-accent/10 border-l-4 border-root-accent' : ''
												}`}
											>
												{renderFlag(c.iso, c.displayName)}
												<span className="truncate flex-1">{c.displayName}</span>
												<span className="text-[10px] text-root-subtle font-mono uppercase bg-root-surface px-1.5 py-0.5 rounded border border-root-accent/20">
													{c.iso?.toUpperCase()}
												</span>
											</button>
										))}
									</div>
								)}
							</div>
						</div>

						{/* Input Pembayaran */}
						<div>
							<label className="block text-[10px] sm:text-xs font-black text-root-accent uppercase tracking-wider mb-2">
								{t("detail_negara_ai.military.paymentAmount")}
							</label>
							<div className="flex items-center gap-2 bg-root-canvas border border-root-accent/40 rounded-xl px-3 h-11">
								<Coins className="w-4 h-4 text-root-accent shrink-0" />
								<input
									type="number"
									min="0"
									value={isPuppet ? 0 : (paymentAmount || "")}
									disabled={isPuppet}
									onChange={(e) => setPaymentAmount(Math.max(0, parseInt(e.target.value) || 0))}
									className="flex-1 bg-transparent text-sm font-sans font-black text-root-text outline-none focus-visible:ring-2 focus-visible:ring-[var(--root-color-accent)] placeholder-root-subtle"
									placeholder="0"
								/>
								{!isPuppet && (
									<button
										type="button"
										onClick={() => handleAddMoney(1000)}
										className="h-8 px-2.5 bg-root-accent hover:bg-[#00e699] active:scale-95 text-root-canvas font-sans font-black text-[11px] rounded-lg flex items-center gap-1 transition-all cursor-pointer shadow-md shrink-0"
										title={t("detail_negara_ai.military.addOneThousand")}
									>
										<ArrowUp className="w-3 h-3" />
										+1k
									</button>
								)}
							</div>
						</div>
					</div>

					{/* Kota target dipilih dari kota-kota yang saat ini dimiliki negara sasaran */}
					<div className="shrink-0">
						<label htmlFor="requested-invasion-target-city" className="block text-[10px] sm:text-xs font-black text-root-accent uppercase tracking-wider mb-2">
							{t("detail_negara_ai.military.targetCity")}
						</label>
						<select
							id="requested-invasion-target-city"
							value={selectedCityId}
							onChange={event => setSelectedCityId(event.target.value)}
							disabled={targetCities.length === 0}
							className="w-full h-11 bg-root-canvas border border-root-accent/40 rounded-xl px-3 text-white font-bold text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
						>
							{targetCities.length === 0
								? <option value="">{t("detail_negara_ai.military.noCityData")}</option>
								: targetCities.map(city => (
									<option key={city.cityId} value={city.cityId}>
										{city.name}{city.isCapital ? ` (${t("detail_negara_ai.capital")})` : ''}
									</option>
								))
							}
						</select>
					</div>

					{/* Success Rate Bar */}
					<div className="bg-root-canvas border border-root-accent/30 rounded-xl p-3 sm:p-4 shrink-0">
						<div className="flex items-center justify-between text-xs font-black text-root-subtle uppercase tracking-wider mb-2.5">
							<span>{t("detail_negara_ai.province.successChance")}</span>
							<span className={`font-black text-sm ${successRate > 50 ? 'text-emerald-400' : successRate > 20 ? 'text-amber-400' : 'text-rose-400'}`}>
								{successRate}%
							</span>
						</div>
						<div className="w-full h-2.5 bg-root-surface rounded-full overflow-hidden border border-root-accent/20">
							<div
								className="h-full bg-gradient-to-r from-amber-500 via-root-accent to-emerald-400 transition-all duration-300"
								style={{ width: `${successRate}%` }}
							/>
						</div>
						{!isPuppet && (
							<p className="text-[10px] text-root-subtle font-semibold mt-2.5">
								{t("detail_negara_ai.military.paymentChanceNote")}
							</p>
						)}
					</div>

					{/* Spacer */}
					<div className="flex-1" />
				</div>

				{/* Footer */}
				<div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-root-accent/20 bg-root-canvas shrink-0 rounded-b-2xl">
					<div className="flex gap-3 justify-end">
						<button
							type="button"
							onClick={onClose}
							className="px-6 py-3 bg-root-surface hover:bg-[#163535] border border-root-accent/30 rounded-xl text-center text-root-text font-black text-xs tracking-wider uppercase transition-all cursor-pointer"
						>
							{t("detail_negara_ai.common.cancel")}
						</button>
						<button
							type="button"
							disabled={!selectedCountry || !targetCities.length || !selectedCityId}
							onClick={() => {
								const targetCity = targetCities.find(city => city.cityId === selectedCityId);
								if (selectedCountry && targetCity) {
									onConfirm(selectedCountry, targetCity, isPuppet ? 0 : paymentAmount);
									onClose();
								}
							}}
							className={`px-6 py-3 rounded-xl text-center font-black text-xs tracking-wider uppercase transition-all shadow-md ${
								selectedCountry && targetCities.length > 0 && selectedCityId
									? "bg-root-accent hover:bg-[#00e699] text-root-canvas border border-root-accent cursor-pointer"
									: "bg-gray-700 text-gray-400 border border-gray-600 cursor-not-allowed opacity-50"
							}`}
						>
							{t("detail_negara_ai.military.suggest")}
						</button>
					</div>
				</div>

			</div>
		</div>
	);

	if (typeof window !== "undefined") {
		return createPortal(modalContent, document.body);
	}

	return modalContent;
}
"use client";

import SharedModalCloseButton from '@/app/page/root_modals_design_menu/ModalCloseButton';
import { ArrowLeft, Flag, Skull, Swords, Trophy, X } from "lucide-react";
import { useLanguage } from "@/app/page/paused_menu/terjemahan_paused_menu/languageLogic";
import { getLocalizedCountryName } from "@/app/logic/countryNameLogic";

interface HasilPertempuranProps {
	isVictory: boolean;
	playerName: string;
	countryName: string;
	onClose: () => void;
	onSelectAction: (action: 'aneksasi' | 'jarah' | 'mundur') => void;
}

export default function HasilPertempuran({
	isVictory,
	playerName,
	countryName,
	onClose,
	onSelectAction,
}: HasilPertempuranProps) {
	const { t, language } = useLanguage();
	const tr = (key: string, params?: Record<string, string | number>) =>
		t(`navigation_defense_attack.${key}`, params);
	const localizedPlayerName = getLocalizedCountryName(playerName, language);
	const localizedCountryName = getLocalizedCountryName(countryName, language);

	return (
		<div className="fixed inset-0 z-50 flex items-center justify-center  p-4 animate-in fade-in duration-200">
			<div className="modal-responsive-shell overflow-y-auto bg-root-surface border border-root-accent/30 rounded-2xl shadow-2xl font-sans text-white relative">
				<div className="bg-root-canvas border-b border-root-accent/20 px-5 sm:px-6 py-4 flex items-center justify-between">
					<div className="flex items-center gap-2.5">
						<Swords className="w-5 h-5 text-root-accent" />
						<h3 className="text-base font-black text-root-accent tracking-wider uppercase">
							{tr("result.report")}
						</h3>
					</div>
					<SharedModalCloseButton
						onClick={onClose}
						className="rounded-lg p-1.5 text-root-subtle hover:text-root-accent cursor-pointer transition-colors"
						aria-label={tr("result.closeLabel")}
					 appearance="custom">
						<X className="h-4 w-4" />
					</SharedModalCloseButton>
				</div>

				<div className="p-5 sm:p-6 space-y-6">
					{isVictory ? (
						<div className="bg-gradient-to-r from-emerald-950/80 via-emerald-900/40 to-emerald-950/80 border-2 border-root-accent/60 rounded-xl p-5 text-center space-y-2 relative overflow-hidden">
							<div className="flex justify-center mb-1">
								<Trophy className="w-10 h-10 text-amber-400 animate-bounce" />
							</div>
							<h2 className="text-xl font-black text-root-accent uppercase tracking-wider">
								{tr("result.victory")}
							</h2>
							<p className="text-xs text-emerald-200/90 font-medium">
								{tr("result.victoryDescription", { player: localizedPlayerName, country: localizedCountryName })}
							</p>
						</div>
					) : (
						<div className="bg-gradient-to-r from-rose-950/80 via-rose-900/40 to-rose-950/80 border-2 border-rose-500/60 rounded-xl p-5 text-center space-y-2">
							<div className="flex justify-center mb-1">
								<Skull className="w-10 h-10 text-rose-400" />
							</div>
							<h2 className="text-xl font-black text-rose-400 uppercase tracking-wider">
								{tr("result.defeat")}
							</h2>
							<p className="text-xs text-rose-200/90 font-medium">
								{tr("result.defeatDescription", { country: localizedCountryName })}
							</p>
						</div>
					)}

					{isVictory ? (
						<div className="space-y-3">
							<span className="text-[11px] font-black uppercase text-root-subtle tracking-wider block">
								{tr("result.chooseAction")}
							</span>

							<div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
								<button
									type="button"
									onClick={() => onSelectAction('aneksasi')}
									className="bg-gradient-to-b from-root-accent/20 to-root-accent/5 border-2 border-root-accent hover:border-amber-400 rounded-xl p-4 flex flex-col items-center justify-between text-center gap-2 hover:scale-[1.02] transition-all cursor-pointer group shadow-[0_0_15px_rgba(0,255,170,0.15)]"
								>
									<Flag className="w-7 h-7 text-root-accent group-hover:scale-110 transition-transform" />
									<div>
										<span className="text-xs font-black text-root-accent block uppercase">{tr("result.annex")}</span>
										<span className="text-[10px] text-emerald-300/80 leading-tight block mt-1">
											{tr("result.annexDescription", { country: localizedCountryName, player: localizedPlayerName })}
										</span>
									</div>
								</button>

								<button
									type="button"
									onClick={() => onSelectAction('jarah')}
									className="bg-[#14232a] border border-root-accent/30 hover:border-root-accent rounded-xl p-4 flex flex-col items-center justify-between text-center gap-2 hover:scale-[1.02] transition-all cursor-pointer group"
								>
									<Trophy className="w-7 h-7 text-amber-400 group-hover:scale-110 transition-transform" />
									<div>
										<span className="text-xs font-black text-amber-400 block uppercase">{tr("result.plunder")}</span>
										<span className="text-[10px] text-[#8ab0b8] leading-tight block mt-1">
											{tr("result.plunderDescription", { country: localizedCountryName })}
										</span>
									</div>
								</button>

								<button
									type="button"
									onClick={() => onSelectAction('mundur')}
									className="bg-[#14232a] border border-root-accent/30 hover:border-root-accent rounded-xl p-4 flex flex-col items-center justify-between text-center gap-2 hover:scale-[1.02] transition-all cursor-pointer group"
								>
									<ArrowLeft className="w-7 h-7 text-slate-400 group-hover:scale-110 transition-transform" />
									<div>
										<span className="text-xs font-black text-slate-300 block uppercase">{tr("result.retreat")}</span>
										<span className="text-[10px] text-[#8ab0b8] leading-tight block mt-1">
											{tr("result.retreatDescription")}
										</span>
									</div>
								</button>
							</div>
						</div>
					) : (
						<div className="pt-2">
							<button
								type="button"
								onClick={() => onSelectAction('mundur')}
								className="w-full py-3.5 bg-[#17272e] hover:bg-[#1f343d] border border-rose-500/40 rounded-xl text-xs font-black uppercase tracking-wider text-rose-300 transition-all cursor-pointer"
							>
								{tr("result.retreatClose")}
							</button>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
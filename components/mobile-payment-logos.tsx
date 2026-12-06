export default function MobilePaymentLogos() {
  const wallets = [
    {
      className: "bg-black",
      src: "/images/payments/orange-money.png",
      alt: "Orange Money",
      width: 440,
      height: 440,
    },
    {
      className: "bg-[#ffcc00]",
      src: "/images/payments/mtn-momo.jpg",
      alt: "MTN MoMo",
      width: 512,
      height: 270,
    },
    {
      className: "bg-[#ef6900]",
      src: "/images/payments/moov-money.webp",
      alt: "Moov Money",
      width: 512,
      height: 512,
    },
    {
      className: "",
      src: "/images/payments/airtel-money.jpg",
      alt: "Airtel Money",
      width: 512,
      height: 512,
    },
    {
      className: "",
      src: "/images/payments/t-money.jpg",
      alt: "T-Money",
      width: 512,
      height: 512,
    },
    {
      className: "bg-[#1cb3df]",
      src: "/images/payments/wave.png",
      alt: "Wave",
      width: 800,
      height: 499,
    },
    {
      className: "bg-[#e70101]",
      src: "/images/payments/m-pesa.jpg",
      alt: "M-Pesa",
      width: 512,
      height: 512,
    },
  ];
  return (
    <section className="mt-[27px]" aria-label="Moyens de paiement mobile">
      <p className="mb-[9px] text-[11px] font-[650] text-[#0a2f5c]">
        Moyens de paiement mobile
      </p>
      <div className="flex flex-wrap items-center gap-2.5 max-[480px]:gap-2">
        {wallets.map((wallet) => (
          <img
            key={wallet.alt}
            className={`block h-[52px] w-[72px] shrink-0 rounded-md object-contain transition duration-200 hover:-translate-y-1 hover:scale-[1.06] hover:shadow-[0_7px_14px_#0a2f5c25] max-[480px]:h-12 max-[480px]:w-16 ${wallet.className}`}
            src={wallet.src}
            alt={wallet.alt}
            width={wallet.width}
            height={wallet.height}
          />
        ))}
      </div>
    </section>
  );
}

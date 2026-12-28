using System;
using System.Drawing;

// QR version 4, correction level L, one byte-mode segment.
// Only the local launcher URL is encoded, never the schedule or player data.
internal static class Qr
{
    const int N = 33, Quiet = 4, DataBytes = 80, CheckBytes = 20;

    public static Bitmap Render(string ascii, int scale)
    {
        if (ascii == null) throw new ArgumentNullException("ascii");
        if (ascii.Length > 78) throw new ArgumentException("QR URL exceeds 78 bytes.", "ascii");
        if (scale < 1 || scale > 100) throw new ArgumentOutOfRangeException("scale");
        foreach (char c in ascii)
            if (c > 127) throw new ArgumentException("QR URL must be ASCII.", "ascii");
        int[] stream = Codewords(ascii);
        int[,] best = null;
        int low = int.MaxValue;
        for (int mask = 0; mask < 8; mask++)
        {
            int[,] matrix = Build(stream, mask);
            int cost = Penalty(matrix);
            if (cost < low) { low = cost; best = matrix; }
        }
        int side = (N + 2 * Quiet) * scale;
        Bitmap image = new Bitmap(side, side);
        using (Graphics g = Graphics.FromImage(image))
        {
            g.Clear(Color.White);
            for (int y = 0; y < N; y++)
                for (int x = 0; x < N; x++)
                    if (best[x, y] > 0)
                        g.FillRectangle(Brushes.Black, (x + Quiet) * scale, (y + Quiet) * scale, scale, scale);
        }
        return image;
    }

    static int Product(int a, int b)
    {
        int p = 0;
        while (b != 0)
        {
            if ((b & 1) != 0) p ^= a;
            b >>= 1;
            a <<= 1;
            if (a >= 256) a ^= 0x11d;
        }
        return p;
    }

    static int[] Codewords(string s)
    {
        // Four mode bits, eight length bits, eight bits per character and four zero bits.
        int[] data = new int[DataBytes + CheckBytes];
        data[0] = 0x40 | (s.Length >> 4);
        data[1] = (s.Length & 15) << 4;
        for (int i = 0; i < s.Length; i++)
        {
            data[i + 1] |= s[i] >> 4;
            data[i + 2] = (s[i] & 15) << 4;
        }
        for (int i = s.Length + 2; i < DataBytes; i++)
            data[i] = (i - s.Length) % 2 == 0 ? 0xec : 0x11;

        // One systematic Reed-Solomon block over GF(256).
        int[] generator = new int[CheckBytes + 1];
        generator[0] = 1;
        int root = 1;
        for (int i = 1; i <= CheckBytes; i++)
        {
            for (int j = i; j > 0; j--) generator[j] ^= Product(generator[j-1], root);
            root = Product(root, 2);
        }
        int[] rem = (int[])data.Clone();
        for (int i = 0; i < DataBytes; i++)
            for (int j = 1; j <= CheckBytes; j++)
                rem[i + j] ^= Product(rem[i], generator[j]);
        Array.Copy(rem, DataBytes, data, DataBytes, CheckBytes);
        return data;
    }

    // Use -1 for white and 1 for black, leaving 0 for unassigned modules.
    static void Target(int[,] a, int cx, int cy, int radius)
    {
        for (int x = Math.Max(0, cx-radius); x <= Math.Min(N-1, cx+radius); x++)
            for (int y = Math.Max(0, cy-radius); y <= Math.Min(N-1, cy+radius); y++)
            {
                int d = Math.Max(Math.Abs(x-cx), Math.Abs(y-cy));
                bool dark = radius == 4 ? d == 3 || d < 2 : d != 1;
                a[x, y] = dark ? 1 : -1;
            }
    }

    static void Format(int[,] a, int mask)
    {
        int raw = (8 | mask) << 10, check = raw;
        for (int i = 14; i >= 10; i--)
            if ((check & (1 << i)) != 0) check ^= 0x537 << (i - 10);
        int info = (raw | check) ^ 0x5412;
        for (int i = 0; i < 15; i++)
        {
            int color = ((info >> i) & 1) == 1 ? 1 : -1;
            if (i < 8) a[8, i < 6 ? i : i+1] = color;
            else a[i == 8 ? 7 : 14-i, 8] = color;
            if (i < 8) a[N-1-i, 8] = color;
            else a[8, N-15+i] = color;
        }
        a[8, N-8] = 1;
    }

    static bool Flip(int mask, int x, int y)
    {
        int p = x * y;
        switch (mask)
        {
            case 0: return (x + y) % 2 == 0;
            case 1: return y % 2 == 0;
            case 2: return x % 3 == 0;
            case 3: return (x + y) % 3 == 0;
            case 4: return (y/2 + x/3) % 2 == 0;
            case 5: return p % 2 + p % 3 == 0;
            case 6: return (p % 2 + p % 3) % 2 == 0;
            default: return (p % 3 + x + y) % 2 == 0;
        }
    }

    static int[,] Build(int[] stream, int mask)
    {
        int[,] a = new int[N, N];
        Target(a, 3, 3, 4);
        Target(a, N-4, 3, 4);
        Target(a, 3, N-4, 4);
        Target(a, N-7, N-7, 2);
        for (int i = 8; i < N-8; i++) a[i, 6] = a[6, i] = (i % 2 == 0) ? 1 : -1;
        Format(a, mask);
        int bit = 0;
        bool up = true;
        for (int right = N-1; right > 0; right -= 2)
        {
            if (right == 6) right--;
            for (int t = 0; t < N; t++)
            {
                int y = up ? N-1-t : t;
                for (int x = right; x >= right-1; x--)
                {
                    if (a[x, y] != 0) continue;
                    bool dark = bit/8 < stream.Length && (stream[bit/8] & (128 >> (bit % 8))) != 0;
                    a[x, y] = dark ^ Flip(mask, x, y) ? 1 : -1;
                    bit++;
                }
            }
            up = !up;
        }
        return a;
    }

    static int Penalty(int[,] a)
    {
        int cost = 0, black = 0;
        for (int line = 0; line < 2*N; line++)
        {
            int last = 0, run = 0, pattern = 0;
            for (int i = 0; i < N; i++)
            {
                int color = line < N ? a[i, line] : a[line-N, i];
                run = color == last ? run+1 : 1;
                last = color;
                if (run >= 5) cost += run == 5 ? 3 : 1;
                pattern = ((pattern << 1) | (color > 0 ? 1 : 0)) & 2047;
                if (i >= 10 && (pattern == 0x5d0 || pattern == 0x05d)) cost += 40;
                if (line >= N) continue;
                if (color > 0) black++;
                if (i > 0 && line > 0 && color == a[i-1, line] && color == a[i, line-1]
                    && color == a[i-1, line-1]) cost += 3;
            }
        }
        return cost + Math.Abs(black*20 - N*N*10)/(N*N)*10;
    }
}

#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>

static inline uint16_t rgb_to_565(uint8_t r, uint8_t g, uint8_t b) {
    return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
}

void encode_dxt1(const uint8_t *rgb, int width, int height, uint8_t *out) {
    int blocks_x = width / 4;
    int blocks_y = height / 4;
    size_t out_idx = 0;

    for (int by = 0; by < blocks_y; by++) {
        int py_start = by * 4;
        for (int bx = 0; bx < blocks_x; bx++) {
            int px_start = bx * 4;
            uint8_t block_r[16], block_g[16], block_b[16];
            int min_lum = 999999, max_lum = -1;
            uint8_t min_c[3] = {0, 0, 0};
            uint8_t max_c[3] = {255, 255, 255};

            for (int iy = 0; iy < 4; iy++) {
                int py = py_start + iy;
                int row_offset = (py * width + px_start) * 3;
                for (int ix = 0; ix < 4; ix++) {
                    int i = iy * 4 + ix;
                    uint8_t r = rgb[row_offset + ix * 3];
                    uint8_t g = rgb[row_offset + ix * 3 + 1];
                    uint8_t b = rgb[row_offset + ix * 3 + 2];
                    block_r[i] = r; block_g[i] = g; block_b[i] = b;
                    int lum = r * 30 + g * 59 + b * 11;
                    if (lum < min_lum) { min_lum = lum; min_c[0] = r; min_c[1] = g; min_c[2] = b; }
                    if (lum > max_lum) { max_lum = lum; max_c[0] = r; max_c[1] = g; max_c[2] = b; }
                }
            }

            uint16_t c0_565 = rgb_to_565(max_c[0], max_c[1], max_c[2]);
            uint16_t c1_565 = rgb_to_565(min_c[0], min_c[1], min_c[2]);
            uint8_t c0[3], c1[3];
            if (c0_565 < c1_565) {
                uint16_t t = c0_565; c0_565 = c1_565; c1_565 = t;
                memcpy(c0, min_c, 3); memcpy(c1, max_c, 3);
            } else {
                if (c0_565 == c1_565 && c0_565 < 65535) c0_565++;
                memcpy(c0, max_c, 3); memcpy(c1, min_c, 3);
            }

            uint8_t c2[3] = { (uint8_t)((2 * c0[0] + c1[0]) / 3), (uint8_t)((2 * c0[1] + c1[1]) / 3), (uint8_t)((2 * c0[2] + c1[2]) / 3) };
            uint8_t c3[3] = { (uint8_t)((c0[0] + 2 * c1[0]) / 3), (uint8_t)((c0[0] + 2 * c1[1]) / 3), (uint8_t)((c0[0] + 2 * c1[2]) / 3) };
            const uint8_t *colors[4] = { c0, c1, c2, c3 };

            uint32_t bits = 0;
            for (int i = 0; i < 16; i++) {
                int pr = block_r[i], pg = block_g[i], pb = block_b[i];
                int best_d = 9999999;
                int best_idx = 0;
                for (int ci = 0; ci < 4; ci++) {
                    int dr = pr - colors[ci][0];
                    int dg = pg - colors[ci][1];
                    int db = pb - colors[ci][2];
                    int dist = dr * dr + dg * dg + db * db;
                    if (dist < best_d) { best_d = dist; best_idx = ci; }
                }
                bits |= ((uint32_t)best_idx) << (i * 2);
            }

            out[out_idx++] = c0_565 & 0xFF;
            out[out_idx++] = (c0_565 >> 8) & 0xFF;
            out[out_idx++] = c1_565 & 0xFF;
            out[out_idx++] = (c1_565 >> 8) & 0xFF;
            out[out_idx++] = bits & 0xFF;
            out[out_idx++] = (bits >> 8) & 0xFF;
            out[out_idx++] = (bits >> 16) & 0xFF;
            out[out_idx++] = (bits >> 24) & 0xFF;
        }
    }
}

int main(int argc, char **argv) {
    if (argc < 5) {
        fprintf(stderr, "Usage: %s <raw_rgb_in> <dds_out> <width> <height>\n", argv[0]);
        return 1;
    }
    const char *in_path = argv[1];
    const char *out_path = argv[2];
    int width = atoi(argv[3]);
    int height = atoi(argv[4]);

    FILE *fin = fopen(in_path, "rb");
    if (!fin) { perror("fopen in"); return 1; }
    size_t rgb_size = (size_t)width * height * 3;
    uint8_t *rgb = malloc(rgb_size);
    if (!rgb) { perror("malloc rgb"); fclose(fin); return 1; }
    if (fread(rgb, 1, rgb_size, fin) != rgb_size) { perror("fread"); free(rgb); fclose(fin); return 1; }
    fclose(fin);

    size_t num_blocks = ((size_t)width / 4) * (height / 4);
    size_t out_size = num_blocks * 8;
    uint8_t *blocks = malloc(out_size);
    if (!blocks) { perror("malloc blocks"); free(rgb); return 1; }

    encode_dxt1(rgb, width, height, blocks);
    free(rgb);

    FILE *fout = fopen(out_path, "wb");
    if (!fout) { perror("fopen out"); free(blocks); return 1; }

    uint8_t header[128] = {0};
    header[0] = 'D'; header[1] = 'D'; header[2] = 'S'; header[3] = ' ';
    *(uint32_t*)(header + 4) = 124; // size
    *(uint32_t*)(header + 8) = 0x00081007; // flags
    *(uint32_t*)(header + 12) = height;
    *(uint32_t*)(header + 16) = width;
    *(uint32_t*)(header + 20) = ((width + 3) / 4) * 8 * ((height + 3) / 4);
    *(uint32_t*)(header + 28) = 1; // mipmap count
    *(uint32_t*)(header + 76) = 32; // pixel format size
    *(uint32_t*)(header + 80) = 0x4; // DDPF_FOURCC
    header[84] = 'D'; header[85] = 'X'; header[86] = 'T'; header[87] = '1';
    *(uint32_t*)(header + 108) = 0x1000; // DDSCAPS_TEXTURE

    fwrite(header, 1, 128, fout);
    fwrite(blocks, 1, out_size, fout);
    fclose(fout);
    free(blocks);
    return 0;
}
